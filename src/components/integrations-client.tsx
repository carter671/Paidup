"use client";

import { useState } from "react";
import { usePlaidLink } from "react-plaid-link";
import { useMergeLink } from "@mergeapi/react-merge-link";
import { Button } from "@/components/ui";
import { mergeExchange, mergeLink, plaidExchange, plaidLinkToken } from "@/server/actions";

export function PlaidConnect({ label }: { label: string }) {
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { open, ready } = usePlaidLink({
    token,
    onSuccess: async (publicToken, metadata) => {
      await plaidExchange(publicToken, metadata.institution?.name);
      window.location.reload();
    },
  });
  return (
    <div>
      <Button
        type="button"
        onClick={async () => {
          setError(null);
          try {
            const result = await plaidLinkToken();
            setToken(result.linkToken);
            setTimeout(() => open(), 0);
          } catch (err) {
            setError(err instanceof Error ? err.message : "Plaid link failed.");
          }
        }}
        disabled={Boolean(token) && !ready}
      >
        {label}
      </Button>
      {error ? <p className="mt-2 text-[13px] text-overdue">{error}</p> : null}
    </div>
  );
}

export function MergeConnect() {
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { open, isReady } = useMergeLink({
    linkToken: token || undefined,
    onSuccess: async (publicToken) => {
      await mergeExchange(publicToken);
      window.location.reload();
    },
  });
  return (
    <div>
      <Button
        type="button"
        variant="secondary"
        onClick={async () => {
          const result = await mergeLink();
          if ("error" in result && result.error) {
            setError(result.error);
            return;
          }
          if ("linkToken" in result && result.linkToken) {
            setToken(result.linkToken);
            setTimeout(() => open(), 50);
          }
        }}
        disabled={Boolean(token) && !isReady}
      >
        Connect accounting
      </Button>
      {error ? <p className="mt-2 text-[13px] text-overdue">{error}</p> : null}
    </div>
  );
}
