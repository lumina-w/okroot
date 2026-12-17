import type { Meta, StoryObj } from "@storybook/react-vite";
import { Pill, type PillVariant } from "#ui/atoms/Pill";

const VARIANTS: PillVariant[] = ["condition", "warning", "ok", "caution", "no", "onDeep", "eyebrow", "filter", "filterActive"];

const meta = {
  title: "Atoms/Pill",
  component: Pill,
  args: { children: "Sin gluten", variant: "condition" },
  argTypes: { variant: { control: "select", options: VARIANTS } },
} satisfies Meta<typeof Pill>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const AllVariants: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      {VARIANTS.map((variant) =>
        variant === "onDeep" ? (
          <span key={variant} className="rounded-full bg-accent-emphasis p-1">
            <Pill variant={variant}>{variant}</Pill>
          </span>
        ) : (
          <Pill key={variant} variant={variant}>{variant}</Pill>
        ),
      )}
    </div>
  ),
};
