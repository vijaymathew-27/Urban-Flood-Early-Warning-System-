import asyncio
from datetime import datetime, timezone
from app.core.database import SessionLocal
from app.models.location import Location
from app.services.risk_service import evaluate_location_risk
from app.services.threat_service import evaluate_automatic_threats_for_location
from app.core.logging_config import logger

_scheduler_task: asyncio.Task = None
_running: bool = False


async def _periodic_threat_scan_loop(interval_seconds: int = 20):
    global _running
    logger.info(f"Background threat & risk scanner active (interval: {interval_seconds}s).")
    weather_sync_ticks = 0
    while _running:
        try:
            await asyncio.sleep(interval_seconds)
            weather_sync_ticks += 1
            with SessionLocal() as db:
                # Every 15 ticks (~300 seconds / 5 mins), attempt external weather sync
                if weather_sync_ticks >= 15:
                    weather_sync_ticks = 0
                    try:
                        from app.services.weather import weather_service
                        await weather_service.sync_all_configured_locations(db)
                    except Exception as w_err:
                        logger.debug(f"Periodic weather sync non-critical failure: {w_err}")

                locations = db.query(Location).all()
                for loc in locations:
                    try:
                        evaluate_location_risk(db, loc.id)
                        evaluate_automatic_threats_for_location(db, loc)
                    except Exception as loc_err:
                        logger.debug(f"Scan error for location {loc.name}: {loc_err}")
        except asyncio.CancelledError:
            logger.info("Background scanner loop cancelled.")
            break
        except Exception as e:
            logger.error(f"Error in background threat scan loop: {e}")
            await asyncio.sleep(5)


def start_scheduler(interval_seconds: int = 20):
    global _scheduler_task, _running
    if not _running:
        _running = True
        _scheduler_task = asyncio.create_task(_periodic_threat_scan_loop(interval_seconds))
        logger.info("Started background threat assessment scheduler.")


def stop_scheduler():
    global _scheduler_task, _running
    _running = False
    if _scheduler_task and not _scheduler_task.done():
        _scheduler_task.cancel()
        logger.info("Stopped background threat assessment scheduler.")
