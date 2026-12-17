import type { Meta, StoryObj } from "@storybook/react-vite";

import tokens from "#ui/tokens/tokens.json";

const meta = { title: "Foundations/Shape", tags: ["autodocs"] } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Radius: Story = {
  render: () => (
    <ul className="grid list-none grid-cols-3 gap-4 p-0">
      {Object.entries(tokens.radius).map(([name, value]) => (
        <li key={name} className="font-body text-caption text-fg">
          <span
            aria-hidden="true"
            className="mb-2 block h-16 border border-border-strong bg-accent-subtle"
            style={{ borderRadius: `var(--okroot-radius-${name})` }}
          />
          rounded-{name} <span className="text-fg-muted">({value})</span>
        </li>
      ))}
    </ul>
  ),
};

export const Shadows: Story = {
  render: () => (
    <ul className="grid list-none grid-cols-3 gap-6 p-0">
      {Object.keys(tokens.shadow).map((name) => (
        <li key={name} className="font-body text-caption text-fg">
          <span
            aria-hidden="true"
            className="mb-2 block h-16 rounded-surface bg-surface"
            style={{ boxShadow: `var(--okroot-shadow-${name})` }}
          />
          shadow-{name}
        </li>
      ))}
    </ul>
  ),
};
