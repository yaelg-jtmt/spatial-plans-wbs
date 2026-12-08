import { useState } from "react";
import { supabase } from "../lib/supabase.js";

export default function Login({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authError) throw authError;
      if (!data.session) throw new Error("No session returned");
      onLogin?.(data.session);
    } catch {
      setError("ההתחברות נכשלה. בדקי את כתובת המייל והסיסמה.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} dir="rtl" className="mx-auto max-w-sm space-y-4 rounded-xl border bg-white p-6">
      <h2 className="text-xl font-bold">התחברות למצב עבודה</h2>
      <label className="block">
        <span>כתובת מייל</span>
        <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full rounded-lg border p-2" />
      </label>
      <label className="block">
        <span>סיסמה</span>
        <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 w-full rounded-lg border p-2" />
      </label>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button type="submit" disabled={loading} className="w-full rounded-lg bg-blue-600 p-2 font-bold text-white disabled:opacity-50">
        {loading ? "מתחברת..." : "התחברות"}
      </button>
    </form>
  );
}
