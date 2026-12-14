// solc-js ships no types. We only ever call compile(standardJsonInput).
declare module 'solc' {
  const solc: { compile: (input: string) => string }
  export default solc
}
