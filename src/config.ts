const env = import.meta.env

function clean(value: string | undefined): string | undefined {
  const trimmed = value?.trim()
  return trimmed ? trimmed : undefined
}

export const config = {
  microsoft: {
    clientId: clean(env.VITE_MS_CLIENT_ID),
    tenant: clean(env.VITE_MS_TENANT) ?? 'common',
  },
  google: {
    clientId: clean(env.VITE_GOOGLE_CLIENT_ID),
  },
  financeUrl: clean(env.VITE_FINANCE_URL),
  userName: clean(env.VITE_USER_NAME),
}
