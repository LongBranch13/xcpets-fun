# Counterparty Core 11.6.0 official image + the one runtime patch the 11.5.0:3 package carried:
# Bitcoin 29.5:2 on StartOS publishes the four required ZeroMQ types plus pubhashblock, and follow.py demanded exactly four.
# The check becomes "the four required types are present". No protocol/consensus change. The build fails if the line is not found exactly once.
ARG BASE=counterparty/counterparty:v11.6.0
FROM ${BASE}
RUN set -e; f=$(python -c "import counterpartycore, os; print(os.path.join(os.path.dirname(counterpartycore.__file__), 'lib/parser/follow.py'))"); \
    n=$(grep -c '    if notification_types != sorted(NOTIFICATION_TYPES):' "$f"); test "$n" = 1; \
    sed -i 's/    if notification_types != sorted(NOTIFICATION_TYPES):/    if not set(NOTIFICATION_TYPES).issubset(notification_types):/' "$f"; \
    grep -q 'if not set(NOTIFICATION_TYPES).issubset(notification_types):' "$f"; \
    python -c "import counterpartycore.lib.config as c; assert c.__version__ == '11.6.0', c.__version__"
