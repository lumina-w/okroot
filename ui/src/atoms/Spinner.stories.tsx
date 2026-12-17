import type { Meta, StoryObj } from "@storybook/react-vite";
import { Spinner } from "#ui/atoms/Spinner";

const meta = { title: "Atoms/Spinner", component: Spinner, args: { size: 24, label: "Cargando" } } satisfies Meta<typeof Spinner>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Large: Story = { args: { size: 40 } };
