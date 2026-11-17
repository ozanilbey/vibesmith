// Created by create-claude-app (base scaffold). See DECISIONS.md.
// Replaces create-next-app's starter page, which uses raw palette colours that the tokens check
// forbids. Colours here come from semantic tokens only. Replace this page with the product.
export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background px-6 text-foreground">
      <h1 className="text-3xl font-semibold tracking-tight">{{name}}</h1>
      <p className="max-w-prose text-center text-muted-foreground">{{idea_jsx}}</p>
      <p className="text-sm text-muted-foreground">
        Decisions are in <code>DECISIONS.md</code>; rules in <code>CLAUDE.md</code>; gates in{" "}
        <code>npm run check</code>.
      </p>
    </main>
  );
}
