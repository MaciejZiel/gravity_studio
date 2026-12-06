from __future__ import annotations

import pygame
import pytest

from orbit_sim.config import REFERENCE_HEIGHT
from orbit_sim.ui import ControlBar, TimelineStrip


@pytest.fixture(autouse=True)
def fonts():
    pygame.font.init()
    yield
    pygame.font.quit()


def _tray(buttons, ui_scale: float) -> pygame.Rect:
    pad = int(16 * ui_scale)
    return buttons[0].rect.unionall([b.rect for b in buttons[1:]]).inflate(pad, pad)


@pytest.mark.parametrize("width,height", [(1280, 720), (1366, 768), (1600, 900), (1920, 1080), (2560, 1440)])
@pytest.mark.parametrize("focus_mode", [False, True])
def test_bottom_button_bar_stays_clear_of_the_timeline_panel(width, height, focus_mode):
    ui_scale = max(0.74, min(1.55, height / REFERENCE_HEIGHT))
    buttons = ControlBar().build_buttons(
        width,
        height,
        ui_scale,
        paused=False,
        live_mode=True,
        sound_enabled=True,
        show_orbits=True,
        show_labels=True,
        show_missions=True,
        show_sky=True,
        story_mode=False,
        scale_mode="expanded",
        focus_mode=focus_mode,
    )
    slider = TimelineStrip().build_slider(width, height, ui_scale, 0.5)
    panel = TimelineStrip.panel_rect(slider, ui_scale)

    assert not _tray(buttons, ui_scale).colliderect(panel)
    screen = pygame.Rect(0, 0, width, height)
    assert all(screen.contains(b.rect) for b in buttons)
    assert not any(a.rect.colliderect(b.rect) for i, a in enumerate(buttons) for b in buttons[i + 1 :])
