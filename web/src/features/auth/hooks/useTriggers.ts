import { useCallback } from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from "@tanstack/react-query";

import { triggersApi } from "@/features/auth/api/authApi";
import { useAuthStore } from "@/features/auth/stores/auth";
import { db } from "@/shared/db/db";
import type { ApiError } from "@/shared/types/http";
import type {
  AddTriggerPayload,
  UserTrigger,
} from "@/features/auth/types/auth";

export interface UseTriggersResult {
  triggers: UserTrigger[];
  isLoading: boolean;
  add: (payload: AddTriggerPayload) => Promise<UserTrigger>;
  remove: (id: number) => Promise<void>;
  isAdding: boolean;
  isRemoving: boolean;
  error: ApiError | null;
  listQuery: UseQueryResult<UserTrigger[], ApiError>;
  addMutation: UseMutationResult<UserTrigger, ApiError, AddTriggerPayload>;
  removeMutation: UseMutationResult<void, ApiError, number>;
}

export function useTriggers(): UseTriggersResult {
  const queryClient = useQueryClient();
  const access = useAuthStore((s) => s.access);

  const listQuery = useQuery<UserTrigger[], ApiError>({
    queryKey: ["triggers"],
    queryFn: () => triggersApi.list(),
    enabled: Boolean(access),
    staleTime: 60 * 1000,
  });

  const addMutation = useMutation<UserTrigger, ApiError, AddTriggerPayload>({
    mutationFn: (payload) => triggersApi.add(payload),
    onSuccess: async () => {
      // Only the server knows which recipes contain the new ingredient, so the
      // ones saved for offline use can no longer be trusted.
      await db.recipes.clear().catch(() => {});
      queryClient.invalidateQueries({ queryKey: ["recipes"] });
      queryClient.invalidateQueries({ queryKey: ["triggers"] });
    },
  });

  const removeMutation = useMutation<void, ApiError, number>({
    mutationFn: (id) => triggersApi.remove(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["triggers"] });
    },
  });

  const add = useCallback(
    (payload: AddTriggerPayload) => addMutation.mutateAsync(payload),
    [addMutation],
  );
  const remove = useCallback(
    (id: number) => removeMutation.mutateAsync(id),
    [removeMutation],
  );

  return {
    triggers: listQuery.data ?? [],
    isLoading: listQuery.isLoading,
    add,
    remove,
    isAdding: addMutation.isPending,
    isRemoving: removeMutation.isPending,
    error: listQuery.error ?? addMutation.error ?? removeMutation.error ?? null,
    listQuery,
    addMutation,
    removeMutation,
  };
}
