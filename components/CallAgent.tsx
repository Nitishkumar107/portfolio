"use client";
import Script from "next/script";
import { useEffect, useState } from "react";
import { getSignedUrl } from "@/actions/get-signed-url";

export function CallAgent() {
    const [signedUrl, setSignedUrl] = useState<string | null>(null);

    useEffect(() => {
        const fetchSignedUrl = async () => {
            try {
                const { signedUrl: url } = await getSignedUrl();
                setSignedUrl(url);
            } catch (error) {
                console.error("Failed to get signed URL for ElevenLabs:", error);
            }
        };

        fetchSignedUrl();
    }, []);

    if (!signedUrl) return null; // Or return a loading state/placeholder

    return (
        <>
            <Script
                src="https://unpkg.com/@elevenlabs/convai-widget-embed"
                strategy="afterInteractive"
            />

            {/* Use signed-url instead of agent-id if provided */}
            {/* Note: The exact attribute might be signed-url or we might need to set it via JS if the element doesn't support the attribute directly in types yet. Assuming 'signed-url' attribute works based on docs. */}
            <elevenlabs-convai signed-url={signedUrl}></elevenlabs-convai>

            <style jsx global>{`
                elevenlabs-convai {
                    position: fixed;
                    bottom: 100px; /* Move up to avoid overlap with Chat */
                    right: 20px;
                    z-index: 50;
                }
            `}</style>
        </>
    );
}
