/* 토스페이스 이모지. 글꼴을 못 불러오면 기기 기본 이모지로 보인다. */
export function Tf({ children }: { children: string }) {
  return <span className="tf" aria-hidden="true">{children}</span>;
}

const requirementEmoji: Array<[RegExp, string]> = [
  [/^total$/, "🎓"], [/general/, "📚"], [/university/, "🏫"], [/exploration/, "🧭"],
  [/level3000/, "🚀"], [/medical/, "🤖"], [/primary/, "🧬"], [/language/, "🌏"],
  [/practical|information/, "💻"], [/major|double/, "🎯"], [/prior|duplicate/, "🔁"],
];

export function emojiForRequirement(id: string): string {
  return requirementEmoji.find(([pattern]) => pattern.test(id))?.[1] ?? "📌";
}
