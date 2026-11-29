"use client";

import { deleteAdminLoanLead } from "@/app/actions";

export function DeleteLoanLeadButton({ id }: { id: string }) {
  return (
    <form action={deleteAdminLoanLead} onSubmit={(event) => {
      if (!window.confirm("Permanently delete this loan application and its history?")) event.preventDefault();
    }}>
      <input type="hidden" name="id" value={id} />
      <button className="btn small danger-button" type="submit">Delete</button>
    </form>
  );
}
