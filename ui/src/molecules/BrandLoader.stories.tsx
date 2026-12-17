import type { Meta, StoryObj } from "@storybook/react-vite";
import { BrandLoader } from "#ui/molecules/BrandLoader";

const meta = { title: "Molecules/BrandLoader", component: BrandLoader, args: { fullscreen: false, label: "Cargando tu día" } } satisfies Meta<typeof BrandLoader>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Inline: Story = {};
export const Fullscreen: Story = { args: { fullscreen: true }, parameters: { layout: "fullscreen" } };
