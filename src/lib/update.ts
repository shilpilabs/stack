import { check } from "@tauri-apps/plugin-updater"
import { relaunch } from "@tauri-apps/plugin-process"
import { toast } from "sonner"

/** Look for a newer release. `manual`: say what happened and ask before installing. Otherwise: stay quiet and install it. */
export async function checkForUpdates(manual: boolean) {
  const id = manual ? toast.loading("Checking for updates…") : undefined
  try {
    const u = await check()
    if (!u) { if (manual) toast.success("Stack is up to date", { id }); return }
    const install = async () => {
      const t = toast.loading(`Installing Stack ${u.version}…`)
      try {
        await u.downloadAndInstall()
        toast.success(`Stack ${u.version} is installed`, { id: t, duration: Infinity, action: { label: "Restart", onClick: () => relaunch() } })
      } catch { toast.error("Update failed. Try again later.", { id: t }) }
    }
    if (manual) toast(`Stack ${u.version} is available`, { id, duration: Infinity, action: { label: "Install", onClick: install } })
    else await install()
  } catch { if (manual) toast.error("Couldn't check for updates. Are you online?", { id }) }
}
