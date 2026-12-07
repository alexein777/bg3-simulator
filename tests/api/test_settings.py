"""Server settings from the environment (api/settings.py, roadmap L1)."""

from ipaddress import ip_network

import pytest

from bg3sim.api.settings import ServerSettings
from bg3sim.application.limits import RequestLimits


def test_defaults_are_safe_for_a_public_server() -> None:
    settings = ServerSettings.from_env({})

    assert settings == ServerSettings()
    assert settings.limits == RequestLimits(100_000, 10_000, 20)
    assert (settings.queue_seconds, settings.rate_per_minute) == (10, 60)
    assert settings.trusted_proxies == ()
    assert settings.cache_entries == 256
    assert settings.limits.max_turn_cost == 500
    assert settings.max_body_bytes == 131_072
    # One slot per sweep worker, at least 2.
    assert [settings.concurrency_slots(w) for w in (1, 2, 12)] == [2, 2, 12]


def test_every_setting_can_be_overridden() -> None:
    settings = ServerSettings.from_env(
        {
            'BG3SIM_MAX_TURNS': '50000',
            'BG3SIM_MAX_SWEEP_TURNS': ' 2000 ',
            'BG3SIM_MAX_SWEEP_ACS': '15',
            'BG3SIM_MAX_CONCURRENT': '3',
            'BG3SIM_QUEUE_SECONDS': '0',
            'BG3SIM_RATE_PER_MINUTE': '0',
            'BG3SIM_TRUSTED_PROXIES': '172.18.0.0/16, 10.0.0.2 ,::1',
            'BG3SIM_CACHE_ENTRIES': '0',
            'BG3SIM_MAX_TURN_COST': '800',
            'BG3SIM_MAX_BODY_BYTES': '65536',
        }
    )

    assert settings.cache_entries == 0
    assert settings.max_body_bytes == 65_536

    assert settings.limits == RequestLimits(50_000, 2_000, 15, 800)
    assert settings.concurrency_slots(12) == 3
    assert (settings.queue_seconds, settings.rate_per_minute) == (0, 0)
    assert settings.trusted_proxies == (
        ip_network('172.18.0.0/16'),
        ip_network('10.0.0.2/32'),
        ip_network('::1/128'),
    )


@pytest.mark.parametrize(
    ('name', 'value', 'expected'),
    [
        ('BG3SIM_MAX_TURNS', '0', 'be a whole number of at least 1'),
        ('BG3SIM_MAX_SWEEP_ACS', 'many', 'be a whole number of at least 1'),
        ('BG3SIM_MAX_CONCURRENT', '0', 'be a whole number of at least 1'),
        ('BG3SIM_QUEUE_SECONDS', '-1', 'be a whole number of at least 0'),
        ('BG3SIM_RATE_PER_MINUTE', '1.5', 'be a whole number of at least 0'),
        ('BG3SIM_TRUSTED_PROXIES', '10.0.0.1, proxy.local', 'list IP addresses'),
        ('BG3SIM_CACHE_ENTRIES', '-5', 'be a whole number of at least 0'),
        ('BG3SIM_MAX_TURN_COST', '0', 'be a whole number of at least 1'),
        ('BG3SIM_MAX_BODY_BYTES', '512', 'be a whole number of at least 1024'),
    ],
)
def test_bad_values_stop_the_app_with_the_variables_name(
    name: str, value: str, expected: str
) -> None:
    with pytest.raises(ValueError, match=f'{name} must {expected}'):
        ServerSettings.from_env({name: value})
