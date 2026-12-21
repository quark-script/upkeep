import { Component, type ReactNode } from 'react'
import { downloadBackup } from '../lib/backup'
import { Btn, PageTitle } from './ui'

/** Shows this in place of a screen that failed, instead of a blank page. */
export default class ErrorScreen extends Component<{ children: ReactNode }, { error: unknown }> {
  state = { error: null }

  static getDerivedStateFromError(error: unknown) {
    return { error: error ?? 'Unknown error' }
  }

  render() {
    if (this.state.error == null) return this.props.children
    return (
      <div className="pt-6 px-4 max-w-md mx-auto text-text">
        <PageTitle kicker="Something went wrong" title="This screen failed." />
        <p className="font-sans text-[14px] text-text-dim leading-[21px]">
          Your data is still on this device. Download a backup to be safe, then try again.
        </p>
        <p className="font-mono text-[12px] text-text-dim leading-[18px] mt-3 break-words">{String(this.state.error)}</p>
        <div className="flex gap-2 mt-6">
          <Btn variant="secondary" onClick={downloadBackup} className="flex-1">Backup</Btn>
          <Btn onClick={() => window.location.reload()} className="flex-1">Try again</Btn>
        </div>
      </div>
    )
  }
}
