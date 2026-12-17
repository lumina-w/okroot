import type { Meta, StoryObj } from "@storybook/react-vite";
import { Header } from "#ui/organisms/Header";

const meta = {
  title: "Organisms/Header",
  component: Header,
  args: { eyebrow: "Diario", title: "Hoy", subtitle: "Llevas 1.250 de 1.900 kcal" },
} satisfies Meta<typeof Header>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithGreeting: Story = { args: { greeting: "Hola, Ana", eyebrowTone: "primary", secondaryEyebrow: "Martes 12" } };
