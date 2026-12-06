import { useState } from "react";
import { Layers3 } from "lucide-react";

/**
 * Renders a 16:9 course thumbnail with lazy loading below the fold and a
 * SkillBridge-branded fallback when no image is set or loading fails.
 */
export function CourseThumbnail({ src, eager = false, variant = "card" }) {
  const [failedSrc, setFailedSrc] = useState(null);
  const normalizedSrc = typeof src === "string" ? src.trim() : "";
  const showImage = Boolean(normalizedSrc) && failedSrc !== normalizedSrc;

  return (
    <div className={`course-thumb course-thumb-${variant}`} aria-hidden="true">
      {showImage ? (
        <img
          src={normalizedSrc}
          alt=""
          width={800}
          height={450}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          onError={() => setFailedSrc(normalizedSrc)}
        />
      ) : (
        <div
          className="course-thumb-fallback"
          data-testid="course-thumb-fallback"
        >
          <span className="course-thumb-badge">
            <Layers3 size={variant === "detail" ? 28 : 24} />
          </span>
          <span className="course-thumb-wordmark">SkillBridge</span>
        </div>
      )}
    </div>
  );
}
