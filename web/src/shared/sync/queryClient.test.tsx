import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, useMutation, useQuery } from "@tanstack/react-query";

import { createQueryClient } from "@/shared/sync/queryClient";
import { appWrapper, goOffline, goOnline } from "@/test/offline";

afterEach(goOnline);

function renderBoth(client: QueryClient) {
  const mutationFn = vi.fn(async () => "queued");
  const queryFn = vi.fn(async () => "cached");
  const { result } = renderHook(
    () => ({
      mutation: useMutation({ mutationFn }),
      query: useQuery({ queryKey: ["probe"], queryFn }),
    }),
    { wrapper: appWrapper(client) },
  );
  return { result, mutationFn, queryFn };
}

describe("createQueryClient", () => {
  // Documents the default the app must not use: nothing runs without network.
  it("React Query's default mode pauses without a network", async () => {
    // The online manager only listens while a client is mounted.
    const { result, mutationFn } = renderBoth(new QueryClient());
    await waitFor(() => expect(result.current.query.data).toBe("cached"));

    act(goOffline);
    act(() => result.current.mutation.mutate());
    await waitFor(() => expect(result.current.mutation.isPaused).toBe(true));
    expect(mutationFn).not.toHaveBeenCalled();
  });

  it("runs mutations and queries without a network", async () => {
    const { result, mutationFn, queryFn } = renderBoth(createQueryClient());
    await waitFor(() => expect(result.current.query.data).toBe("cached"));

    act(goOffline);
    act(() => result.current.mutation.mutate());
    await waitFor(() => expect(result.current.mutation.data).toBe("queued"));
    expect(mutationFn).toHaveBeenCalledTimes(1);

    await act(async () => {
      await result.current.query.refetch();
    });
    expect(queryFn).toHaveBeenCalledTimes(2);
  });

  it("opened offline, shows the error at once and refetches on reconnect", async () => {
    goOffline();
    const queryFn = vi.fn(async (): Promise<string> => {
      throw new Error("no network");
    });
    const { result } = renderHook(
      () => useQuery({ queryKey: ["probe"], queryFn }),
      { wrapper: appWrapper() },
    );
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(queryFn).toHaveBeenCalledTimes(1);

    queryFn.mockResolvedValue("fresh");
    act(goOnline);
    await waitFor(() => expect(result.current.data).toBe("fresh"));
  });
});
