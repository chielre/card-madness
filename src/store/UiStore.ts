import { defineStore } from 'pinia'
import { watch } from 'vue'

let settlePendingConfirm: ((result: boolean) => void) | null = null

export const useUiStore = defineStore('ui', {
  state: () => ({
    isSettingsOpen: false,
    isJoinLobbyOpen: false,
    isConfirmOpen: false,
    confirmTitle: 'Are you sure?',
    confirmMessage: '',
    confirmConfirmText: 'Confirm',
    confirmCancelText: 'Cancel',
    confirmIsDestructive: false,
    confirmId: 0,
    confirmResult: null as null | boolean,
    confirmResultId: 0,
  }),
  actions: {
    openSettings() {
      this.isSettingsOpen = true
    },
    closeSettings() {
      this.isSettingsOpen = false
    },
    openJoinLobby() {
      this.isJoinLobbyOpen = true
    },
    closeJoinLobby() {
      this.isJoinLobbyOpen = false
    },
    confirmAction(payload?: {
      title?: string
      message?: string
      confirmText?: string
      cancelText?: string
      destructive?: boolean
    }) {
      this.confirmId += 1
      this.confirmResult = null
      this.confirmTitle = payload?.title ?? 'Are you sure?'
      this.confirmMessage = payload?.message ?? ''
      this.confirmConfirmText = payload?.confirmText ?? 'Confirm'
      this.confirmCancelText = payload?.cancelText ?? 'Cancel'
      this.confirmIsDestructive = payload?.destructive ?? false
      this.isConfirmOpen = true
      return this.confirmId
    },
    confirmActionAsync(payload?: {
      title?: string
      message?: string
      confirmText?: string
      cancelText?: string
      destructive?: boolean
    }) {
      settlePendingConfirm?.(false)
      const confirmId = this.confirmAction(payload)
      return new Promise<boolean>((resolve) => {
        const settle = (result: boolean) => {
          stop()
          if (settlePendingConfirm === settle) settlePendingConfirm = null
          resolve(result)
        }
        const stop = watch(
          () => this.confirmResultId,
          (resultId) => {
            if (resultId !== confirmId) return
            settle(!!this.confirmResult)
          }
        )
        settlePendingConfirm = settle
      })
    },
    resolveConfirm(result: boolean) {
      this.isConfirmOpen = false
      this.confirmResult = result
      this.confirmResultId = this.confirmId
    },
  },
})
