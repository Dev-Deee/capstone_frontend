"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { userApi } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

// Deleting your own account. Says plainly what happens, asks for the password
// again, then signs out. Used in Account Settings and on the consent page,
// since someone who withdrew consent may delete their account.
export default function DeleteAccount() {
  const { logout } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function handleDelete(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setDeleting(true);
    try {
      await userApi.deleteMe(password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't delete your account");
      setDeleting(false);
      return;
    }
    setPassword("");
    await logout();
    router.replace("/login?deleted=1");
  }

  return (
    <section aria-labelledby="delete-account-heading">
      <h2 id="delete-account-heading" className="text-sm font-semibold text-gray-900 mb-2">Delete account</h2>
      <p className="text-sm text-gray-600 mb-3">This can&apos;t be undone. When you delete your account:</p>
      <ul className="text-sm text-gray-600 mb-5 list-disc pl-5 space-y-1">
        <li>Your name, email, phone number, student ID and photo are removed.</li>
        <li>You&apos;re signed out on every device, and your saved devices, fingerprint or face sign-in and notifications are removed.</li>
        <li>Your attendance and submissions stay in your school&apos;s records, under &quot;Deleted User&quot;, so class statistics stay correct.</li>
        <li>You can&apos;t sign in again with this email. To come back, you&apos;d need a new account.</li>
      </ul>
      <p className="text-sm text-gray-600 mb-5">
        If you&apos;re the only super admin of a school, make someone else a super admin there first.
      </p>
      {!open ? (
        <button type="button" onClick={() => setOpen(true)}
          className="text-sm px-4 py-2 rounded-lg border border-red-300 text-red-800 hover:bg-red-50 font-medium">
          Delete my account
        </button>
      ) : (
        <form onSubmit={handleDelete} className="space-y-3">
          <label htmlFor="delete-account-password" className="block text-sm text-gray-800">
            Enter your password to delete your account
          </label>
          <input id="delete-account-password" type="password" autoComplete="current-password" required
            value={password} onChange={(e) => setPassword(e.target.value)}
            className="w-full max-w-sm rounded-lg border border-gray-300 px-3 py-2 text-sm" />
          {error && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800">{error}</div>
          )}
          <div className="flex gap-2">
            <button type="submit" disabled={deleting || password.length === 0}
              className="text-sm px-4 py-2 rounded-lg bg-red-700 text-white hover:bg-red-800 disabled:opacity-50 font-medium">
              {deleting ? "Deleting…" : "Delete my account"}
            </button>
            <button type="button" disabled={deleting}
              onClick={() => { setOpen(false); setPassword(""); setError(null); }}
              className="text-sm px-4 py-2 rounded-lg border border-gray-300 text-gray-800 hover:bg-gray-50 font-medium">
              Cancel
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
