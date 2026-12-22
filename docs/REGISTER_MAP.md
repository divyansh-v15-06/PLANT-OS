# PLANT//OS — Modbus TCP Register Map

All addresses in `configs/tags/tags.yaml` are **zero-based protocol offsets**.

| PLC | Port | Zone | Key Equipment |
|---|---:|---|---|
| PLC-01 | 5021 | Z01 | M-101, M-102, M-103 |
| PLC-02 | 5022 | Z02 | M-201, M-202, M-203, M-204, M-205 |
| PLC-03 | 5023 | Z03 | M-301, M-302 |
| PLC-04 | 5024 | Z04 | M-401, M-402 |
| PLC-05 | 5025 | Z05 | M-501, M-502, M-503 |

See `configs/tags/tags.yaml` for exact table (`coil`, `discrete_input`, `holding_register`), address, encoding (`bool`, `uint16`, `int16`), scale, and offset per tag.
