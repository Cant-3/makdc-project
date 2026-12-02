# Legal contract approval workflow

## Approval path

1. Sales handles the order as usual and sends it to Finance. Finance selects **Postpaid** in the payment setup, attaches the order's PDF or Word contract (maximum 8 MB), and submits it for review.
2. A Lawyer reviews the document, records comments, and either forwards it to the Manager or returns it to Finance for correction.
3. The Manager records a review and forwards it to the CEO, or returns it to the Lawyer.
4. The CEO records final approval, or returns it to the Manager.
5. Finance releases the order only after CEO approval. The system then notifies Sales, who can continue their normal order workflow. Finance can correct and resubmit a contract returned by the Lawyer.

Review actions and comments are retained in the contract's review history and linked to the order. Postpaid cannot be selected through Sales order creation or set up through the regular prepaid payment endpoint. Contract files are only downloadable through the authenticated API.

## Account setup

Create the Lawyer account in **Super Admin → Users → Add User**, choosing the existing **Lawyer** role and Lawyer Department. The account is not created with a shared default password.

## Deployment

Apply the `20261202202500_contract_approval_workflow` Prisma migration and regenerate the Prisma client (`npm --prefix backend run db:generate`) before deploying the API and frontend changes.
