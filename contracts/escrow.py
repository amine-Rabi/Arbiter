# { "Depends": "py-genlayer:1jb45aa8ynh2a9c9xn3b7qqh8sm5q93hwfp7jqmwsfhh8jpz09h6" }
"""
AI-adjudicated freelance escrow.

A client locks funds together with natural-language acceptance criteria. A
freelancer submits a deliverable (a public URL). The contract then makes a
*subjective* judgment — does the deliverable meet the criteria? — by fetching
the deliverable and asking an LLM. That judgment is the on-chain state
transition that needs consensus, so it runs under Optimistic Democracy: the
leader proposes a verdict and validators independently re-run the same
judgment, agreeing only when the decision matches.

Consensus boundary
------------------
- Frontend owns: wallet UX, job listing, previews, status polling, timestamps.
- Contract owns: the escrowed amount, the criteria, the deliverable evidence,
  the validator-verified accept/reject decision, and the settlement (which
  party becomes able to withdraw the funds).
- External source owns: the deliverable page. Validators re-fetch it; it is not
  trusted blindly.
"""

from genlayer import *

import json
import typing
from dataclasses import dataclass


# --- Error classification (see write-contract skill) ------------------------
ERROR_EXPECTED = "[EXPECTED]"   # business logic — deterministic, must match
ERROR_EXTERNAL = "[EXTERNAL]"   # external 4xx — deterministic, must match
ERROR_TRANSIENT = "[TRANSIENT]"  # network/5xx — agree if both transient
ERROR_LLM = "[LLM_ERROR]"       # LLM misbehavior — disagree, force rotation


# --- Job lifecycle ----------------------------------------------------------
STATUS_OPEN = "OPEN"            # funded, awaiting a deliverable
STATUS_SUBMITTED = "SUBMITTED"  # deliverable in, awaiting AI evaluation
STATUS_APPROVED = "APPROVED"    # AI accepted — funds credited to freelancer
STATUS_REJECTED = "REJECTED"    # AI rejected — funds credited back to client


@allow_storage
@dataclass
class Job:
    id: str
    client: Address
    freelancer: Address
    criteria: str            # natural-language acceptance criteria
    atto_amount: u256        # escrowed value, atto-scale (value * 10^18)
    status: str
    deliverable_url: str
    verdict_reasoning: str   # the AI's explanation for the decision


class FreelanceEscrow(gl.Contract):
    owner: Address
    jobs: TreeMap[str, Job]
    job_ids: DynArray[str]
    job_count: u256
    # Withdrawable balances credited on settlement (pull-payment pattern).
    pending_withdrawals: TreeMap[Address, u256]

    def __init__(self) -> None:
        self.owner = gl.message.sender_address
        self.job_count = u256(0)

    # ----------------------------------------------------------------------
    # Views
    # ----------------------------------------------------------------------
    @gl.public.view
    def get_job(self, job_id: str) -> dict:
        if job_id not in self.jobs:
            raise gl.vm.UserError(f"{ERROR_EXPECTED} Unknown job: {job_id}")
        return self._job_to_dict(self.jobs[job_id])

    @gl.public.view
    def list_jobs(self) -> list:
        return [self._job_to_dict(self.jobs[jid]) for jid in self.job_ids]

    @gl.public.view
    def get_withdrawable(self, account: str) -> str:
        addr = Address(account)
        amount = self.pending_withdrawals[addr] if addr in self.pending_withdrawals else u256(0)
        return str(amount)

    @gl.public.view
    def get_stats(self) -> dict:
        return {
            "total_jobs": str(self.job_count),
            "owner": self.owner.as_hex,
        }

    # ----------------------------------------------------------------------
    # Job creation — client locks funds with the transaction value
    # ----------------------------------------------------------------------
    @gl.public.write.payable
    def create_job(self, criteria: str, freelancer: str) -> str:
        value = gl.message.value
        if value == 0:
            raise gl.vm.UserError(f"{ERROR_EXPECTED} Must escrow a non-zero amount")
        if not criteria or not criteria.strip():
            raise gl.vm.UserError(f"{ERROR_EXPECTED} Criteria must not be empty")

        freelancer_addr = Address(freelancer)
        client_addr = gl.message.sender_address
        if freelancer_addr == client_addr:
            raise gl.vm.UserError(f"{ERROR_EXPECTED} Client and freelancer must differ")

        job_id = f"job-{self.job_count}"
        self.jobs[job_id] = Job(
            id=job_id,
            client=client_addr,
            freelancer=freelancer_addr,
            criteria=criteria.strip(),
            atto_amount=u256(value),
            status=STATUS_OPEN,
            deliverable_url="",
            verdict_reasoning="",
        )
        self.job_ids.append(job_id)
        self.job_count = u256(self.job_count + 1)
        return job_id

    # ----------------------------------------------------------------------
    # Freelancer submits a deliverable URL
    # ----------------------------------------------------------------------
    @gl.public.write
    def submit_deliverable(self, job_id: str, deliverable_url: str) -> None:
        job = self._require_job(job_id)
        if gl.message.sender_address != job.freelancer:
            raise gl.vm.UserError(f"{ERROR_EXPECTED} Only the assigned freelancer may submit")
        if job.status != STATUS_OPEN:
            raise gl.vm.UserError(f"{ERROR_EXPECTED} Job not open for submission (status={job.status})")
        url = deliverable_url.strip()
        if not (url.startswith("http://") or url.startswith("https://")):
            raise gl.vm.UserError(f"{ERROR_EXPECTED} Deliverable must be an http(s) URL")

        job.deliverable_url = url
        job.status = STATUS_SUBMITTED

    # ----------------------------------------------------------------------
    # The consensus-critical step: AI adjudication under Optimistic Democracy
    # ----------------------------------------------------------------------
    @gl.public.write
    def evaluate(self, job_id: str) -> dict:
        job = self._require_job(job_id)
        if job.status != STATUS_SUBMITTED:
            raise gl.vm.UserError(
                f"{ERROR_EXPECTED} Job not awaiting evaluation (status={job.status})"
            )

        criteria = job.criteria
        url = job.deliverable_url

        def leader_fn() -> dict:
            return _adjudicate(criteria, url)

        def validator_fn(leaders_res: gl.vm.Result) -> bool:
            # Leader errored: re-derive and compare error classes.
            if not isinstance(leaders_res, gl.vm.Return):
                return _handle_leader_error(leaders_res, leader_fn)

            leader = leaders_res.calldata
            # Independent verification: the validator re-runs the full judgment
            # (re-fetch + re-prompt) and must agree on the decision field.
            validator = leader_fn()

            if not isinstance(leader, dict) or "approved" not in leader:
                return False
            # The substantive decision must match. Reasoning text may differ.
            return bool(leader["approved"]) == bool(validator["approved"])

        result = gl.vm.run_nondet_unsafe(leader_fn, validator_fn)

        approved = bool(result["approved"])
        reasoning = str(result.get("reasoning", ""))[:1000]

        job.verdict_reasoning = reasoning
        if approved:
            job.status = STATUS_APPROVED
            self._credit(job.freelancer, job.atto_amount)
        else:
            job.status = STATUS_REJECTED
            self._credit(job.client, job.atto_amount)

        return {
            "job_id": job_id,
            "approved": approved,
            "reasoning": reasoning,
            "status": job.status,
        }

    # ----------------------------------------------------------------------
    # Pull-payment withdrawal of settled funds
    # ----------------------------------------------------------------------
    @gl.public.write
    def withdraw(self) -> str:
        account = gl.message.sender_address
        if account not in self.pending_withdrawals:
            raise gl.vm.UserError(f"{ERROR_EXPECTED} Nothing to withdraw")
        amount = self.pending_withdrawals[account]
        if amount == 0:
            raise gl.vm.UserError(f"{ERROR_EXPECTED} Nothing to withdraw")
        # Effects before interaction (checks-effects-interactions).
        self.pending_withdrawals[account] = u256(0)
        gl.get_contract_at(account).emit_transfer(value=amount)
        return str(amount)

    # ----------------------------------------------------------------------
    # Internal helpers
    # ----------------------------------------------------------------------
    def _require_job(self, job_id: str) -> Job:
        if job_id not in self.jobs:
            raise gl.vm.UserError(f"{ERROR_EXPECTED} Unknown job: {job_id}")
        return self.jobs[job_id]

    def _credit(self, account: Address, amount: u256) -> None:
        current = self.pending_withdrawals[account] if account in self.pending_withdrawals else u256(0)
        self.pending_withdrawals[account] = u256(current + amount)

    def _job_to_dict(self, job: Job) -> dict:
        return {
            "id": job.id,
            "client": job.client.as_hex,
            "freelancer": job.freelancer.as_hex,
            "criteria": job.criteria,
            "atto_amount": str(job.atto_amount),
            "status": job.status,
            "deliverable_url": job.deliverable_url,
            "verdict_reasoning": job.verdict_reasoning,
        }


# --- Pure helpers (module scope, easy to unit-test) -------------------------
def _adjudicate(criteria: str, url: str) -> dict:
    """
    Fetch the deliverable and ask an LLM whether it satisfies the criteria.

    Returns a dict with stable decision fields: {"approved": bool, "reasoning": str}.
    Only the decision is consensus-critical; reasoning is informational.
    """
    content = gl.nondet.web.render(url, mode="text")
    # Bound the content so the prompt stays within reasonable limits.
    excerpt = content[:6000]

    prompt = f"""You are an impartial reviewer settling a freelance escrow.

ACCEPTANCE CRITERIA (written by the client):
{criteria}

DELIVERABLE CONTENT (fetched from the freelancer's submitted URL):
{excerpt}

Decide whether the deliverable satisfies ALL of the acceptance criteria.
Be strict but fair: judge only against the stated criteria, not personal taste.
Respond ONLY with a JSON object of the form:
{{"approved": true or false, "reasoning": "one or two sentences"}}"""

    analysis = gl.nondet.exec_prompt(prompt, response_format="json")
    return _parse_verdict(analysis)


def _parse_verdict(analysis: typing.Any) -> dict:
    """Defensively parse the LLM verdict into stable decision fields."""
    if isinstance(analysis, str):
        analysis = _parse_json(analysis)
    if not isinstance(analysis, dict):
        raise gl.vm.UserError(f"{ERROR_LLM} Non-dict verdict: {type(analysis)}")

    raw = analysis.get("approved")
    if raw is None:
        for alt in ("approve", "accepted", "pass", "passed", "result"):
            if alt in analysis:
                raw = analysis[alt]
                break
    if raw is None:
        raise gl.vm.UserError(
            f"{ERROR_LLM} Missing 'approved'. Keys: {list(analysis.keys())}"
        )

    approved = _coerce_bool(raw)
    reasoning = analysis.get("reasoning")
    if not isinstance(reasoning, str):
        reasoning = str(reasoning) if reasoning is not None else ""
    return {"approved": approved, "reasoning": reasoning}


def _coerce_bool(value: typing.Any) -> bool:
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return value != 0
    if isinstance(value, str):
        v = value.strip().lower()
        if v in ("true", "yes", "approved", "accept", "pass", "passed", "1"):
            return True
        if v in ("false", "no", "rejected", "reject", "fail", "failed", "0"):
            return False
    raise gl.vm.UserError(f"{ERROR_LLM} Non-boolean approval: {value}")


def _parse_json(text: str) -> dict:
    import re
    first = text.find("{")
    last = text.rfind("}")
    if first == -1 or last == -1:
        raise gl.vm.UserError(f"{ERROR_LLM} No JSON object in response")
    text = text[first:last + 1]
    text = re.sub(r",(?!\s*?[\{\[\"\'\w])", "", text)
    return json.loads(text)


def _handle_leader_error(leaders_res: gl.vm.Result, leader_fn: typing.Callable) -> bool:
    leader_msg = leaders_res.message if hasattr(leaders_res, "message") else ""
    try:
        leader_fn()
        return False  # leader errored, validator succeeded — disagree
    except gl.vm.UserError as e:
        validator_msg = e.message if hasattr(e, "message") else str(e)
        if validator_msg.startswith(ERROR_EXPECTED) or validator_msg.startswith(ERROR_EXTERNAL):
            return validator_msg == leader_msg
        if validator_msg.startswith(ERROR_TRANSIENT) and leader_msg.startswith(ERROR_TRANSIENT):
            return True
        return False
    except Exception:
        return False
