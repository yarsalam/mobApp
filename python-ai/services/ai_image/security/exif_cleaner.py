import io
import logging
from PIL import Image, ImageOps

logger = logging.getLogger(__name__)


class EXIFCleaner:
    """Decode and re-encode an image so metadata such as EXIF is not retained."""

    @staticmethod
    def clean(image_data: bytes) -> bytes:
        if not image_data:
            raise ValueError("Empty image")

        try:
            with Image.open(io.BytesIO(image_data)) as source:
                source.verify()

            with Image.open(io.BytesIO(image_data)) as source:
                image = ImageOps.exif_transpose(source)
                if image.mode not in ("RGB", "L"):
                    image = image.convert("RGB")
                elif image.mode == "L":
                    image = image.convert("RGB")

                output = io.BytesIO()
                image.save(output, format="JPEG", quality=85, optimize=True)
                cleaned = output.getvalue()
                if not cleaned:
                    raise ValueError("Image re-encoding produced no data")
                return cleaned
        except Exception as exc:
            logger.warning("Image decode/metadata cleaning failed: %s", exc)
            raise ValueError("Image could not be safely decoded") from exc
