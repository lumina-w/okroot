import type { Meta, StoryObj } from "@storybook/react-vite";
import { Alert } from "#ui/molecules/Alert";

const meta = {
  title: "Molecules/Alert",
  component: Alert,
  args: { children: "Guardamos tu comida.", variant: "success", placement: "inline" },
  argTypes: {
    variant: { control: "inline-radio", options: ["destructive", "error", "info", "success"] },
    placement: { control: "inline-radio", options: ["inline", "floating"] },
  },
} satisfies Meta<typeof Alert>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Success: Story = {};
export const Info: Story = { args: { variant: "info", children: "Tus datos se sincronizan al volver la conexión." } };
export const ErrorState: Story = { args: { variant: "error", children: "No pudimos guardar. Intenta de nuevo." } };
export const Dismissible: Story = { args: { onDismiss: () => {} } };
