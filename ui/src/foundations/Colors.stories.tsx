import type { Meta, StoryObj } from "@storybook/react-vite";

import tokens from "#ui/tokens/tokens.json";
import { colorUsage } from "#ui/tokens/usage";

const meta = { title: "Foundations/Colors", tags: ["autodocs"] } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const primitive = (reference: string) => reference.replace(/^\{palette\.(.+)\}$/, "$1");

export const Roles: Story = {
  render: () => (
    <ul className="grid list-none gap-3 p-0 sm:grid-cols-2">
      {Object.entries(tokens.color).map(([role, reference]) => (
        <li key={role} className="flex items-start gap-3 rounded-surface border border-border bg-surface p-3">
          <span
            aria-hidden="true"
            className="h-12 w-12 shrink-0 rounded-sm border border-border"
            style={{ background: `var(--okroot-color-${role})` }}
          />
          <div>
            <p className="m-0 font-body text-label-md text-fg">{role}</p>
            <p className="m-0 font-body text-caption text-fg-muted">
              {primitive(reference)}. {colorUsage[role]}
            </p>
          </div>
        </li>
      ))}
    </ul>
  ),
};

export const Palette: Story = {
  render: () => (
    <ul className="grid list-none grid-cols-3 gap-3 p-0 sm:grid-cols-6">
      {Object.entries(tokens.palette).map(([name, value]) => (
        <li key={name} className="font-body text-caption text-fg">
          <span
            aria-hidden="true"
            className="mb-1 block h-12 rounded-sm border border-border"
            style={{ background: `var(--okroot-palette-${name})` }}
          />
          {name}
          <br />
          <span className="text-fg-muted">{value}</span>
        </li>
      ))}
    </ul>
  ),
};
