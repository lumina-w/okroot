import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Stepper } from "#ui/molecules/Stepper";

const meta = {
  title: "Molecules/Stepper",
  component: Stepper,
  args: { value: 1, onDecrement: () => {}, onIncrement: () => {}, decrementLabel: "Quitar una porción", incrementLabel: "Agregar una porción" },
} satisfies Meta<typeof Stepper>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: function Render(args) {
    const [value, setValue] = useState(1);
    return (
      <Stepper
        {...args}
        value={value}
        onDecrement={() => setValue((current) => Math.max(0, current - 1))}
        onIncrement={() => setValue((current) => current + 1)}
      />
    );
  },
};
