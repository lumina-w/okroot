import type { Meta, StoryObj } from "@storybook/react-vite";
import { Plus } from "lucide-react";
import { Button } from "#ui/atoms/Button";

const meta = {
  title: "Atoms/Button",
  component: Button,
  args: { children: "Guardar", variant: "primary", size: "md", fullWidth: false },
  argTypes: {
    variant: { control: "inline-radio", options: ["primary", "secondary", "destructive"] },
    size: { control: "inline-radio", options: ["md", "lg"] },
  },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Primary: Story = {};
export const Secondary: Story = { args: { variant: "secondary" } };
export const Destructive: Story = { args: { variant: "destructive", children: "Eliminar" } };
export const Large: Story = { args: { size: "lg", fullWidth: true } };
export const WithIcon: Story = { args: { icon: <Plus size={18} aria-hidden="true" />, children: "Agregar" } };
export const Disabled: Story = { args: { disabled: true } };
