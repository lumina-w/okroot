import type { Meta, StoryObj } from "@storybook/react-vite";
import { Toast } from "#ui/molecules/Toast";

const meta = {
  title: "Molecules/Toast",
  component: Toast,
  args: { message: "Receta guardada en favoritos", variant: "success", onDismiss: () => {}, duration: 600000 },
  argTypes: { variant: { control: "inline-radio", options: ["success", "error", "info"] } },
} satisfies Meta<typeof Toast>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Success: Story = {};
export const ErrorState: Story = { args: { variant: "error", message: "No pudimos guardar la receta" } };
export const Info: Story = { args: { variant: "info", message: "Sin conexión: guardamos tus cambios" } };
