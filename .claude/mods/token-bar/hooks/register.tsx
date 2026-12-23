import { atom, read, update } from 'claude-code'
import type { Register, SessionContextUsage, SessionRateLimit } from 'claude-code'

import type { Usage } from '../types'

const usage = atom({ plugin: 'token-bar', key: 'usage' } as const, null)
const isHidden = atom({ plugin: 'token-bar', key: 'isHidden' } as const, false)

const LIMIT_NAMES: Record<string, string> = {
  five_hour: '5-hour limit',
  seven_day: 'Weekly limit',
  spend_limit: 'Spend limit',
}

const toUsage = (
  context: SessionContextUsage,
  limits: readonly SessionRateLimit[],
): Usage => ({
  tokens: context.tokens ?? null,
  window: context.window,
  percent: context.percent ?? null,
  limits: limits.map(one => ({ kind: one.kind, percent: one.percentUsed })),
})

const short = (n: number) =>
  n >= 1_000_000
    ? `${Number((n / 1_000_000).toFixed(1))}M`
    : n >= 1000
      ? `${Math.round(n / 1000)}K`
      : `${n}`

const colorOf = (percent: number) =>
  percent >= 85 ? 'error' : percent >= 60 ? 'warning' : 'success'

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'token-bar',
      description: 'Show or hide the token bar',
    })
    const now = await $.session.usage()
    await update($, usage, () => toUsage(now.context, now.rateLimits))

    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    await update($, usage, () => toUsage(e.context, e.rateLimits))

    return next(e)
  })

  on('command.run', { command: 'token-bar' }, async $ => {
    const wasHidden = await read($, isHidden)
    await update($, isHidden, () => !wasHidden)

    return { text: wasHidden ? 'Token bar shown.' : 'Token bar hidden.' }
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const now = await read($, usage)

    if (e.props.hasSurvey || now === null || (await read($, isHidden))) {
      return next(e)
    }

    const { Box, Button, Text } = $.ui.resolve(e)
    const isTerminal = e.surface === 'terminal'

    const level = (label: string, percent: number) => {
      const filled = Math.max(1, Math.min(100, Math.round(percent)))

      return (
        <Box flexDirection="column" flexGrow={1}>
          <Text dimColor>
            {label} {Math.round(percent)}%
          </Text>
          <Box
            width="100%"
            height={isTerminal ? 1 : 0.3}
            backgroundColor={isTerminal ? 'userMessageBackground' : 'promptBorder'}
          >
            <Box
              width={`${filled}%`}
              height={isTerminal ? 1 : 0.3}
              backgroundColor={colorOf(percent)}
            />
          </Box>
        </Box>
      )
    }

    const percent = now.percent
    const size =
      now.tokens === null
        ? 'Chat size: known after the next reply'
        : `${short(now.tokens)} of ${short(now.window)} tokens in this chat`
    const advice =
      percent !== null && percent >= 85
        ? ' · almost full, start a new chat'
        : percent !== null && percent >= 60
          ? ' · getting long'
          : ''

    return (
      <Box flexDirection="column" width="100%">
        <Box gap={2} width="100%">
          {percent !== null && level('Chat', percent)}
          {now.limits.map(one =>
            level(LIMIT_NAMES[one.kind] ?? one.kind, one.percent),
          )}
        </Box>
        <Box justifyContent="space-between" width="100%">
          <Text dimColor>
            {size}
            {advice}
          </Text>
          <Button
            key="hide"
            label="Hide"
            onPress={() => update($, isHidden, () => true)}
          />
        </Box>
      </Box>
    )
  })
}
