import { expect, test } from 'claude-code/testing'

const BAND = {
  plugin: 'token-bar',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 10,
    bodyColumns: 80,
    scroll: { offset: 0, bodyRows: 9 },
    view: {},
  },
} as const

const figures = (percent?: number) => ({
  context: {
    window: 200000,
    ...(percent === undefined ? {} : { percent, tokens: percent * 2000 }),
  },
  rateLimits: [{ kind: 'five_hour', percentUsed: 23.5 }],
})

for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
  test(`shows, updates and hides on ${surface}`, async ($, on) => {
    on('command.register', () => ({ value: { command: 'token-bar' } }))
    on('session.usage', () => ({ value: { startedAt: 0, ...figures() } }))
    on('session.start', (_, e) => ({ cwd: e.cwd }))
    on('session.measure', (_, e) => ({ changed: e.changed }))
    on('ui.render', ($, e) => {
      const { Text } = $.ui.resolve(e)
      return <Text>engine</Text>
    })
    await $.session.start({ cwd: '/', surface, isInteractive: true })

    const ui = await $.ui.mount({ ...BAND, surface })
    expect(await ui.find({ type: 'Text', text: /known after/ })).toBeDefined()

    await $.session.measure({ ...figures(90), changed: ['context'] })
    expect(await ui.find({ type: 'Text', text: /Chat 90%/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /180K of 200K.*almost full/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /5-hour limit 24%/ })).toBeDefined()

    await ui.press({ key: 'hide' })
    expect(await ui.find({ type: 'Text', text: /engine/ })).toBeDefined()
    await ui.unmount()
  })
}
