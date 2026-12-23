/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,jsx,ts,tsx}",
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  // 先に書いたプリセットほど優先される。共有プリセットは Tailwind の既定テーマも
  // 伴うため、nativewind より後に置くと nativewind の boxShadow が既定値に戻る。
  presets: [
    require("../../packages/frontend-shared/tailwind-preset.json"),
    require("nativewind/preset"),
  ],
  darkMode: "class",
  plugins: [],
};
