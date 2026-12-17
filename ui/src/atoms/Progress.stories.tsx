import type { Meta, StoryObj } from "@storybook/react-vite";
import { Progress } from "#ui/atoms/Progress";

const meta = {
  title: "Atoms/Progress",
  component: Progress,
  args: { value: 45, label: "Calorías del día" },
  argTypes: { variant: { control: "inline-radio", options: ["normal", "caution", "exceeded"] } },
} satisfies Meta<typeof Progress>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Normal: Story = {};
export const Caution: Story = { args: { value: 85, variant: "caution" } };
export const Exceeded: Story = { args: { value: 100, variant: "exceeded" } };
