import { describe, expect, it, vi, beforeEach } from "vitest";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { NativeDeepLinkHandler } from "@/shared/components/NativeDeepLinkHandler";

const navigate = vi.fn();
let urlOpenHandler: ((event: { url: string }) => void) | null = null;

vi.mock("react-router-dom", async () => {
  const actual =
    await vi.importActual<typeof import("react-router-dom")>(
      "react-router-dom",
    );
  return { ...actual, useNavigate: () => navigate };
});
vi.mock("@/shared/lib/platform", () => ({ isNativeApp: () => true }));
vi.mock("@capacitor/app", () => ({
  App: {
    addListener: vi.fn(
      (_event: string, handler: (event: { url: string }) => void) => {
        urlOpenHandler = handler;
        return Promise.resolve({ remove: vi.fn() });
      },
    ),
  },
}));

describe("NativeDeepLinkHandler", () => {
  beforeEach(() => {
    navigate.mockReset();
    urlOpenHandler = null;
    render(
      <MemoryRouter>
        <NativeDeepLinkHandler />
      </MemoryRouter>,
    );
  });

  it("navigates to the in-app route of an app.okroot.co link", () => {
    urlOpenHandler?.({
      url: "https://app.okroot.co/confirm-email?uid=MQ&token=abc",
    });
    expect(navigate).toHaveBeenCalledWith("/confirm-email?uid=MQ&token=abc");
  });

  it("ignores links to other hosts or schemes", () => {
    urlOpenHandler?.({ url: "https://evil.example.com/login" });
    urlOpenHandler?.({ url: "http://app.okroot.co/login" });
    urlOpenHandler?.({ url: "not a url" });
    expect(navigate).not.toHaveBeenCalled();
  });
});
