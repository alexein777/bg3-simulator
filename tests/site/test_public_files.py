"""
The site's icons and link-preview picture (frontend/public, roadmap L4c).

They're rendered from favicon.svg by frontend/scripts/render-art.mjs, and
served at the site's root. These checks keep them the sizes that
frontend/index.html and the link-preview tags (frontend/vite.config.ts) state.
"""

import re
import struct
import xml.etree.ElementTree as ET
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / 'frontend/public'
PNG_SIGNATURE = b'\x89PNG\r\n\x1a\n'


def png_size(data: bytes) -> tuple[int, int]:
    assert data.startswith(PNG_SIGNATURE), 'not a PNG'
    width, height = struct.unpack('>II', data[16:24])
    return width, height


@pytest.mark.parametrize(
    ('name', 'size'),
    [('social.png', (1200, 630)), ('apple-touch-icon.png', (180, 180))],
)
def test_pictures_have_their_stated_size(name: str, size: tuple[int, int]) -> None:
    assert png_size((PUBLIC / name).read_bytes()) == size


def test_the_ico_holds_one_32_pixel_png() -> None:
    data = (PUBLIC / 'favicon.ico').read_bytes()
    reserved, kind, count = struct.unpack('<HHH', data[:6])
    width, height, _, _, planes, bits, length, offset = struct.unpack(
        '<BBBBHHII', data[6:22]
    )

    assert (reserved, kind, count) == (0, 1, 1)
    assert (width, height, planes, bits) == (32, 32, 1, 32)
    assert offset + length == len(data)
    assert png_size(data[offset:]) == (32, 32)


def test_the_svg_icon_is_an_svg() -> None:
    root = ET.parse(PUBLIC / 'favicon.svg').getroot()
    assert root.tag == '{http://www.w3.org/2000/svg}svg'
    assert root.get('viewBox') == '0 0 64 64'


def test_every_icon_the_page_links_to_exists() -> None:
    page = (ROOT / 'frontend/index.html').read_text()
    linked = re.findall(r'<link rel="(?:icon|apple-touch-icon)" href="/([^"]+)"', page)

    assert sorted(linked) == ['apple-touch-icon.png', 'favicon.ico', 'favicon.svg']
    for name in linked:
        assert (PUBLIC / name).is_file(), name
