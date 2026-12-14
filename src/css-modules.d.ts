declare module '*.module.css' {
  const classes: Readonly<Record<string, string>>
  export const stylesheet: string
  export default classes
}
