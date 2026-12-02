import { getPlatformBranding } from "@/own/branding/service"
import { isOwnFeaturesEnabled } from "@/own/flag"

export async function OwnBrandHeader() {
  if (!isOwnFeaturesEnabled()) {
    return null
  }

  let branding: Awaited<ReturnType<typeof getPlatformBranding>>
  try {
    branding = await getPlatformBranding()
  } catch {
    return null
  }

  return (
    <div className="flex flex-col items-center gap-2 text-center">
      {branding.logoUrl ? (
        // biome-ignore lint/performance/noImgElement: admin-supplied external logo URL cannot rely on static next/image domains
        <img
          alt={branding.platformName}
          className="h-10 w-auto object-contain"
          height={40}
          src={branding.logoUrl}
          width={160}
        />
      ) : null}
      <h1 className="font-semibold text-xl">{branding.platformName}</h1>
      {branding.supportUrl ? (
        <a
          className="text-muted-foreground text-sm underline-offset-4 hover:underline"
          href={branding.supportUrl}
          rel="noopener noreferrer"
          target="_blank"
        >
          Support
        </a>
      ) : null}
    </div>
  )
}
