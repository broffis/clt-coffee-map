import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { type ComponentProps, useState } from "react";
import { fn } from "storybook/test";
import { Button } from "../button/button.component";
import { TextInput } from "../text-input/text-input.component";
import { Dialog } from "./dialog.component";

const meta = {
  component: Dialog,
  args: {
    title: "Edit shop",
    onClose: fn(),
    children: <TextInput label="Shop name" defaultValue="Example Coffee" />,
  },
  render: function DialogStory(args: ComponentProps<typeof Dialog>) {
    const [open, setOpen] = useState(false);
    return (
      <>
        <Button onClick={() => setOpen(true)}>Open dialog</Button>
        {open && (
          <Dialog
            {...args}
            onClose={() => {
              args.onClose();
              setOpen(false);
            }}
          />
        )}
      </>
    );
  },
} satisfies Meta<typeof Dialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithActions: Story = {
  args: { actions: <Button>Save draft</Button> },
};
export const Busy: Story = {
  args: { busy: true, actions: <Button disabled>Saving...</Button> },
};
export const LongContent: Story = {
  args: {
    children: Array.from({ length: 30 }, (_, index) => index + 1).map(
      (number) => <p key={number}>Sample paragraph {number}</p>,
    ),
  },
};
