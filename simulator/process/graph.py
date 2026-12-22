from __future__ import annotations

from dataclasses import dataclass
from simulator.core.config import RouteConfig


@dataclass
class EdgeState:
    config: RouteConfig
    flow_l_min: float = 0.0
    active: bool = True


class ProcessGraph:
    """Directed process graph separating PRODUCT, CIP, and RETURN routes."""

    def __init__(self, routes: list[RouteConfig]) -> None:
        self.edges: dict[str, EdgeState] = {
            r.id: EdgeState(config=r, flow_l_min=0.0, active=r.enabled) for r in routes
        }
        self._outgoing: dict[str, list[EdgeState]] = {}
        self._incoming: dict[str, list[EdgeState]] = {}
        for edge in self.edges.values():
            self._outgoing.setdefault(edge.config.source, []).append(edge)
            self._incoming.setdefault(edge.config.destination, []).append(edge)

    def outgoing(self, node_id: str, route_type: str | None = None) -> list[EdgeState]:
        edges = self._outgoing.get(node_id, [])
        if route_type is None:
            return edges
        return [e for e in edges if e.config.route_type == route_type]

    def incoming(self, node_id: str, route_type: str | None = None) -> list[EdgeState]:
        edges = self._incoming.get(node_id, [])
        if route_type is None:
            return edges
        return [e for e in edges if e.config.route_type == route_type]

    def set_edge_flow(self, edge_id: str, flow_l_min: float) -> float:
        edge = self.edges[edge_id]
        if not edge.active:
            edge.flow_l_min = 0.0
            return 0.0
        capped = max(0.0, min(edge.config.nominal_capacity_l_min, flow_l_min))
        edge.flow_l_min = capped
        return capped

    def reset_flows(self) -> None:
        for edge in self.edges.values():
            edge.flow_l_min = 0.0
