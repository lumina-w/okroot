import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Segmented } from "#ui/molecules/Segmented";

const OPTIONS = [
  { value: "day", label: "Día" },
  { value: "week", label: "Semana" },
  { value: "month", label: "Mes" },
] as const;

const meta = {
  title: "Molecules/Segmented",
  component: Segmented,
  args: { options: OPTIONS, value: "day", onChange: () => {}, "aria-label": "Periodo" },
} satisfies Meta<typeof Segmented>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: function Render(args) {
    const [value, setValue] = useState<string>(args.value);
    return <Segmented {...args} value={value} onChange={setValue} />;
  },
};
