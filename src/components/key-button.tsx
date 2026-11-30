"use client";

import { useState } from "react";
import { createKey } from "@/server/actions";

export function KeyButton() {
  const [token, setToken] = useState<string | null>(null);
  return (
    <form
      className="mt-4 flex gap-2"
      action={async (formData) => {
        const result = await createKey(String(formData.get("name") || "API key"));
        setToken(result.token);
      }}
    >
      <input name="name" placeholder="Key name" className="h-11 flex-1 rounded-[6px] border border-cream-300 px-3" />
      <button className="h-11 rounded-[10px] border border-cream-300 bg-white px-4" type="submit">Create</button>
      {token ? <p className="basis-full break-all text-[13px]">Copy this now. It won't be shown again: {token}</p> : null}
    </form>
  );
}
