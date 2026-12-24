declare module "@emoji-mart/data" {
  const data: unknown;
  export default data;
}

declare module "@emoji-mart/react" {
  const Picker: React.ComponentType<Record<string, unknown>>;
  export default Picker;
}
