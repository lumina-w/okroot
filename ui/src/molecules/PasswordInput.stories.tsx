import type { Meta, StoryObj } from "@storybook/react-vite";
import { PasswordInput } from "#ui/molecules/PasswordInput";

const meta = { title: "Molecules/PasswordInput", component: PasswordInput, args: { label: "Contraseña", placeholder: "Mínimo 8 caracteres" } } satisfies Meta<typeof PasswordInput>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithError: Story = { args: { error: "La contraseña es muy corta", defaultValue: "abc" } };
