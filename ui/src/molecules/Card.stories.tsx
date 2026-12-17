import type { Meta, StoryObj } from "@storybook/react-vite";
import { Card } from "#ui/molecules/Card";

const meta = {
  title: "Molecules/Card",
  component: Card,
  args: { children: <p>Desayuno: avena con fruta, 320 kcal</p> },
} satisfies Meta<typeof Card>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Clickable: Story = { args: { onClick: () => {}, "aria-label": "Ver desayuno" } };
