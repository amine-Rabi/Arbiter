"""Job lifecycle: creation, submission, evaluation, settlement, withdrawal."""

from conftest import CONTRACT, ONE_TOKEN, addr_hex, same_addr, mock_deliverable, mock_verdict


def _create_job(contract, vm, client, freelancer, amount=ONE_TOKEN,
                criteria="Deliver a PNG logo with a transparent background"):
    vm.sender = client
    vm.value = amount
    job_id = contract.create_job(criteria, addr_hex(freelancer))
    vm.value = 0
    return job_id


def test_create_job_locks_funds(direct_vm, direct_deploy, direct_alice, direct_bob):
    contract = direct_deploy(CONTRACT)
    job_id = _create_job(contract, direct_vm, direct_alice, direct_bob)

    job = contract.get_job(job_id)
    assert job["status"] == "OPEN"
    assert same_addr(job["client"], addr_hex(direct_alice))
    assert same_addr(job["freelancer"], addr_hex(direct_bob))
    assert job["atto_amount"] == str(ONE_TOKEN)
    assert job["deliverable_url"] == ""


def test_create_job_requires_value(direct_vm, direct_deploy, direct_alice, direct_bob):
    contract = direct_deploy(CONTRACT)
    direct_vm.sender = direct_alice
    direct_vm.value = 0
    with direct_vm.expect_revert("Must escrow a non-zero amount"):
        contract.create_job("do the thing", addr_hex(direct_bob))


def test_create_job_rejects_self_assignment(direct_vm, direct_deploy, direct_alice):
    contract = direct_deploy(CONTRACT)
    direct_vm.sender = direct_alice
    direct_vm.value = ONE_TOKEN
    with direct_vm.expect_revert("Client and freelancer must differ"):
        contract.create_job("do the thing", addr_hex(direct_alice))


def test_only_freelancer_can_submit(direct_vm, direct_deploy, direct_alice, direct_bob, direct_charlie):
    contract = direct_deploy(CONTRACT)
    job_id = _create_job(contract, direct_vm, direct_alice, direct_bob)

    direct_vm.sender = direct_charlie
    with direct_vm.expect_revert("Only the assigned freelancer may submit"):
        contract.submit_deliverable(job_id, "https://example.com/work")


def test_submit_requires_http_url(direct_vm, direct_deploy, direct_alice, direct_bob):
    contract = direct_deploy(CONTRACT)
    job_id = _create_job(contract, direct_vm, direct_alice, direct_bob)

    direct_vm.sender = direct_bob
    with direct_vm.expect_revert("must be an http(s) URL"):
        contract.submit_deliverable(job_id, "ftp://example.com/work")


def test_submit_moves_to_submitted(direct_vm, direct_deploy, direct_alice, direct_bob):
    contract = direct_deploy(CONTRACT)
    job_id = _create_job(contract, direct_vm, direct_alice, direct_bob)

    direct_vm.sender = direct_bob
    contract.submit_deliverable(job_id, "https://example.com/work")
    assert contract.get_job(job_id)["status"] == "SUBMITTED"


def test_approved_credits_freelancer(direct_vm, direct_deploy, direct_alice, direct_bob):
    contract = direct_deploy(CONTRACT)
    job_id = _create_job(contract, direct_vm, direct_alice, direct_bob)

    direct_vm.sender = direct_bob
    contract.submit_deliverable(job_id, "https://example.com/work")

    mock_deliverable(direct_vm, "A polished PNG logo, transparent background.")
    mock_verdict(direct_vm, approved=True, reasoning="Meets all criteria.")

    direct_vm.sender = direct_alice
    result = contract.evaluate(job_id)

    assert result["approved"] is True
    assert contract.get_job(job_id)["status"] == "APPROVED"
    assert contract.get_withdrawable(addr_hex(direct_bob)) == str(ONE_TOKEN)
    assert contract.get_withdrawable(addr_hex(direct_alice)) == "0"


def test_rejected_refunds_client(direct_vm, direct_deploy, direct_alice, direct_bob):
    contract = direct_deploy(CONTRACT)
    job_id = _create_job(contract, direct_vm, direct_alice, direct_bob)

    direct_vm.sender = direct_bob
    contract.submit_deliverable(job_id, "https://example.com/work")

    mock_deliverable(direct_vm, "An unrelated text file.")
    mock_verdict(direct_vm, approved=False, reasoning="Does not match criteria.")

    direct_vm.sender = direct_alice
    result = contract.evaluate(job_id)

    assert result["approved"] is False
    assert contract.get_job(job_id)["status"] == "REJECTED"
    assert contract.get_withdrawable(addr_hex(direct_alice)) == str(ONE_TOKEN)
    assert contract.get_withdrawable(addr_hex(direct_bob)) == "0"


def test_cannot_evaluate_before_submission(direct_vm, direct_deploy, direct_alice, direct_bob):
    contract = direct_deploy(CONTRACT)
    job_id = _create_job(contract, direct_vm, direct_alice, direct_bob)

    mock_deliverable(direct_vm)
    mock_verdict(direct_vm, approved=True)
    direct_vm.sender = direct_alice
    with direct_vm.expect_revert("not awaiting evaluation"):
        contract.evaluate(job_id)


def test_withdraw_clears_balance(direct_vm, direct_deploy, direct_alice, direct_bob):
    contract = direct_deploy(CONTRACT)
    job_id = _create_job(contract, direct_vm, direct_alice, direct_bob)

    direct_vm.sender = direct_bob
    contract.submit_deliverable(job_id, "https://example.com/work")

    mock_deliverable(direct_vm, "A polished PNG logo, transparent background.")
    mock_verdict(direct_vm, approved=True)
    direct_vm.sender = direct_alice
    contract.evaluate(job_id)

    direct_vm.sender = direct_bob
    withdrawn = contract.withdraw()
    assert withdrawn == str(ONE_TOKEN)
    assert contract.get_withdrawable(addr_hex(direct_bob)) == "0"


def test_withdraw_nothing_reverts(direct_vm, direct_deploy, direct_charlie):
    contract = direct_deploy(CONTRACT)
    direct_vm.sender = direct_charlie
    with direct_vm.expect_revert("Nothing to withdraw"):
        contract.withdraw()
