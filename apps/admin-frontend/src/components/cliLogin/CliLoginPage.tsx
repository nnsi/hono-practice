import { useMutation } from "@tanstack/react-query";
import { useSearch } from "@tanstack/react-router";
import { Terminal } from "lucide-react";

import { useAdminSession } from "../../hooks/useAdminAuth";
import { API_URL, adminClient } from "../../utils/apiClient";
import {
  type CliLoginRequest,
  buildCliCallbackUrl,
  parseCliLoginRequest,
  redirectToCli,
} from "../../utils/cliLogin";

// 値は build 時の mode (build = production / build-stg = stg / dev = development)
const ENVIRONMENT = import.meta.env.MODE;

export function CliLoginPage() {
  const request = parseCliLoginRequest(useSearch({ from: "/cli-login" }));

  return (
    <div className="max-w-lg rounded-xl border border-gray-200 bg-white p-6">
      <div className="mb-4 flex items-center gap-2">
        <Terminal size={20} className="text-gray-700" />
        <h2 className="text-xl font-bold text-gray-900">CLI のログイン</h2>
      </div>
      {request ? (
        <ApprovalForm request={request} />
      ) : (
        <p className="text-sm text-red-600">
          URL が正しくありません。ターミナルで admin login
          をやり直してください。
        </p>
      )}
    </div>
  );
}

function ApprovalForm({ request }: { request: CliLoginRequest }) {
  const session = useAdminSession();
  const mutation = useMutation({
    mutationFn: async () => {
      const res = await adminClient.admin.auth["cli-code"].$post({
        json: { codeChallenge: request.codeChallenge },
      });
      if (!res.ok) throw new Error(`API error: ${res.status}`);
      return res.json();
    },
    onSuccess: ({ code }) => redirectToCli(buildCliCallbackUrl(request, code)),
  });

  return (
    <>
      <p className="mb-4 text-sm text-gray-600">
        この端末の CLI が、次のアカウントで管理者 API
        を使えるようにします。自分で admin login
        を実行した覚えがなければ、許可せずにこのページを閉じてください。
      </p>
      <dl className="mb-6 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="text-gray-500">環境</dt>
        <dd className="font-bold text-gray-900">{ENVIRONMENT}</dd>
        <dt className="text-gray-500">接続先</dt>
        <dd className="break-all text-gray-900">{API_URL}</dd>
        <dt className="text-gray-500">アカウント</dt>
        <dd className="break-all font-bold text-gray-900">
          {session.data?.email}
        </dd>
      </dl>
      <button
        type="button"
        onClick={() => mutation.mutate()}
        disabled={!session.data || mutation.isPending || mutation.isSuccess}
        className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700 disabled:opacity-50"
      >
        CLI に許可
      </button>
      {mutation.isSuccess && (
        <p className="mt-4 text-sm text-gray-600">
          許可しました。ターミナルに戻ってください。
        </p>
      )}
      {mutation.isError && (
        <p className="mt-4 text-sm text-red-600">
          許可できませんでした（{mutation.error.message}）
        </p>
      )}
    </>
  );
}
