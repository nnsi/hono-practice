export type CliContext = {
  fetch: typeof fetch;
  env: Record<string, string | undefined>;
  openBrowser: (url: string) => void;
  stdout: (line: string) => void;
  stderr: (line: string) => void;
};
