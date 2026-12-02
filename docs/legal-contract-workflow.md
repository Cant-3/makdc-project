# Legal contract approval workflow

## Approval path

1. Sales submits the customer's contract from **Sales → Orders → Legal Contracts**. A PDF or Word file is required (maximum 8 MB).
2. A Lawyer reviews the document, records comments, and either forwards it to the Manager or returns it to Sales.
3. The Manager records a review and forwards it to the CEO, or returns it to the Lawyer.
4. The CEO records final approval, or returns it to the Manager. Only CEO-approved contracts are available to Sales for postpaid orders.
5. Sales selects **Postpaid** and the approved contract while creating the order. The order stores a reference to that contract; Finance cannot set up postpaid terms without the approved reference.

Review actions and comments are retained in the contract's review history. Contract files are only downloadable through the authenticated API.

## Account setup

Create the Lawyer account in **Super Admin → Users → Add User**, choosing the existing **Lawyer** role and Lawyer Department. The account is not created with a shared default password.

## Deployment

Apply the `20261202202500_contract_approval_workflow` Prisma migration and regenerate the Prisma client (`npm --prefix backend run db:generate`) before deploying the API and frontend changes.
