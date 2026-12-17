import type { Meta, StoryObj } from "@storybook/react-vite";
import { Input } from "#ui/atoms/Input";

const meta = {
  title: "Atoms/Input",
  component: Input,
  args: { label: "Correo", placeholder: "tu@correo.com", type: "email" },
} satisfies Meta<typeof Input>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithError: Story = { args: { error: "Escribe un correo válido", defaultValue: "tu@correo" } };
export const WithSuffix: Story = { args: { label: "Peso", placeholder: "70", type: "number", suffix: "kg" } };
export const Compact: Story = { args: { compact: true } };
export const Disabled: Story = { args: { disabled: true, defaultValue: "tu@correo.com" } };
