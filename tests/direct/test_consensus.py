"""
Validator agreement under Optimistic Democracy.

These tests exercise the equivalence principle captured by run_nondet_unsafe:
the validator re-runs the adjudication and must AGREE only when the substantive
decision (approved/rejected) matches the leader — even if the reasoning text
differs — and DISAGREE when the decision differs (e.g. a lying leader).
"""

import json

from conftest import CONTRACT, ONE_TOKEN, addr_hex, mock_deliverable, mock_verdict


def _submit(contract, vm, client, freelancer):
    vm.sender = client
    vm.value = ONE_TOKEN
    job_id = contract.create_job("Deliver a PNG logo, transparent background", addr_hex(freelancer))
    vm.value = 0
    vm.sender = freelancer
    contract.submit_deliverable(job_id, "https://example.com/work")
    return job_id


def test_validator_agrees_when_decision_matches(direct_vm, direct_deploy, direct_alice, direct_bob):
    contract = direct_deploy(CONTRACT)
    job_id = _submit(contract, direct_vm, direct_alice, direct_bob)

    mock_deliverable(direct_vm, "A polished PNG logo with transparent background.")
    mock_verdict(direct_vm, approved=True, reasoning="Leader: criteria satisfied.")

    direct_vm.sender = direct_alice
    contract.evaluate(job_id)

    # Validator re-runs with the same decision but DIFFERENT reasoning wording.
    direct_vm.clear_mocks()
    mock_deliverable(direct_vm, "A polished PNG logo with transparent background.")
    direct_vm.mock_llm(
        r".*impartial reviewer.*",
        json.dumps({"approved": True, "reasoning": "Validator: looks good to me."}),
    )
    assert direct_vm.run_validator() is True


def test_validator_disagrees_with_lying_leader(direct_vm, direct_deploy, direct_alice, direct_bob):
    contract = direct_deploy(CONTRACT)
    job_id = _submit(contract, direct_vm, direct_alice, direct_bob)

    # Leader LIES: claims approved on a deliverable that does not meet criteria.
    mock_deliverable(direct_vm, "An unrelated grocery list, no logo at all.")
    mock_verdict(direct_vm, approved=True, reasoning="Leader claims it passes.")

    direct_vm.sender = direct_alice
    contract.evaluate(job_id)

    # Honest validator, re-fetching the same page, concludes it does NOT pass.
    direct_vm.clear_mocks()
    mock_deliverable(direct_vm, "An unrelated grocery list, no logo at all.")
    direct_vm.mock_llm(
        r".*impartial reviewer.*",
        json.dumps({"approved": False, "reasoning": "No logo present."}),
    )
    # Decisions differ → validator must reject the leader's verdict.
    assert direct_vm.run_validator() is False


def test_validator_disagrees_when_leader_errors_but_validator_succeeds(
    direct_vm, direct_deploy, direct_alice, direct_bob
):
    contract = direct_deploy(CONTRACT)
    job_id = _submit(contract, direct_vm, direct_alice, direct_bob)

    mock_deliverable(direct_vm, "A polished PNG logo, transparent background.")
    mock_verdict(direct_vm, approved=True)
    direct_vm.sender = direct_alice
    contract.evaluate(job_id)

    import genlayer.gl.vm as gl_vm

    # Simulate the leader having errored while the validator succeeds → disagree.
    result = direct_vm.run_validator(
        leader_error=gl_vm.UserError("[LLM_ERROR] leader produced garbage")
    )
    assert result is False
