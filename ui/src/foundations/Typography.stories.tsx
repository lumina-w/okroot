import type { Meta, StoryObj } from "@storybook/react-vite";

import tokens from "#ui/tokens/tokens.json";
import { fontUsage } from "#ui/tokens/usage";

const meta = { title: "Foundations/Typography", tags: ["autodocs"] } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Styles: Story = {
  render: () => (
    <div className="flex flex-col gap-5">
      {Object.entries(tokens.font.style).map(([name, style]) => (
        <section key={name} className="border-b border-border pb-4">
          <p className={`okroot-text--${name} m-0 text-fg`}>Come tranquila, OKroot revisa</p>
          <p className="m-0 mt-1 font-body text-caption text-fg-muted">
            {name}: {style.family}, {style.size}, {tokens.font.weight[style.weight as keyof typeof tokens.font.weight]}.{" "}
            {fontUsage[name]}
          </p>
        </section>
      ))}
    </div>
  ),
};
