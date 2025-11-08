import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DraggableCanvas } from './DraggableCanvas';
import { DraggableCard } from './DraggableCard';
import type { Position } from './DraggableCanvas';

export type WhiteboardConfig = {
  cardWidth: number;
  cardHeight: number;
  cardBorderRadius: number;
  spacing: number;
  localStorageKey: string;
};

// Base interface that all whiteboard items must implement
export interface WhiteboardItem {
  id: string;
  type: string; // module type discriminator (e.g., 'note', 'checklist', 'bookmark')
}

// Component registry for different item types
export type WhiteboardComponentMap = {
  [moduleType: string]: {
    CardComponent: React.ComponentType<{
      item: WhiteboardItem;
      isSelected: boolean;
      onClick: () => void;
      onCardClick: (e: React.MouseEvent) => void;
    }>;
    DetailComponent: React.ComponentType<{
      item: WhiteboardItem;
      onClose: () => void;
    }>;
  };
};

export type WhiteboardProps = {
  items: WhiteboardItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onAddNew?: () => void; // Optional - may not make sense for multi-module whiteboard
  config: WhiteboardConfig;
  
  // Component registry mapping item.type to components
  componentMap: WhiteboardComponentMap;
  
  // Optional customization
  emptyStateConfig?: {
    icon: string;
    title: string;
    description: string;
  };
  
  toolbarConfig?: {
    showCount?: boolean;
    addButtonLabel?: string;
    customActions?: React.ReactNode;
  };
};

export function Whiteboard({
  items,
  selectedId,
  onSelect,
  onAddNew,
  config,
  componentMap,
  emptyStateConfig = {
    icon: '📋',
    title: 'No Items Yet',
    description: 'Create your first item to get started',
  },
  toolbarConfig = {
    showCount: true,
  },
}: WhiteboardProps) {
  const [positions, setPositions] = useState<Map<string, Position>>(new Map());
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [frontCardId, setFrontCardId] = useState<string | null>(null);
  const dragStartPos = useRef<{ x: number; y: number } | null>(null);
  const isDraggingRef = useRef(false);
  const canvasRef = useRef<HTMLDivElement>(null);
  const prevItemIdsRef = useRef<Set<string>>(new Set(items.map(item => item.id)));

  // Detect new items and auto-select
  useEffect(() => {
    const currentItemIds = new Set(items.map(item => item.id));
    const newItemId = Array.from(currentItemIds).find(id => !prevItemIdsRef.current.has(id));
    if (newItemId) {
      onSelect(newItemId);
      setFrontCardId(newItemId);
    }
    prevItemIdsRef.current = currentItemIds;
  }, [items, onSelect]);

  // Initialize positions for new items
  useEffect(() => {
    const newPositions = new Map(positions);
    let needsUpdate = false;

    const viewportWidth = canvasRef.current?.clientWidth || 1200;
    const viewportHeight = canvasRef.current?.clientHeight || 800;
    const maxX = viewportWidth - config.cardWidth - config.spacing;
    const maxY = viewportHeight - config.cardHeight - config.spacing;

    items.forEach((item) => {
      if (!newPositions.has(item.id)) {
        const x = config.spacing + Math.random() * Math.max(0, maxX - config.spacing);
        const y = config.spacing + Math.random() * Math.max(0, maxY - config.spacing);
        newPositions.set(item.id, {
          x: Math.max(config.spacing, Math.min(x, maxX)),
          y: Math.max(config.spacing, Math.min(y, maxY))
        });
        needsUpdate = true;
      }
    });

    // Remove positions for deleted items
    newPositions.forEach((_, id) => {
      const itemExists = items.find(item => item.id === id);
      if (!itemExists) {
        newPositions.delete(id);
        needsUpdate = true;
      }
    });

    if (needsUpdate) {
      setPositions(newPositions);
    }
  }, [items, config.cardWidth, config.spacing]);

  // Load positions from localStorage on mount
  useEffect(() => {
    const stored = localStorage.getItem(config.localStorageKey);
    if (stored) {
      try {
        const parsed: Array<{ id: string; position: Position }> = JSON.parse(stored);
        const posMap = new Map<string, Position>();
        parsed.forEach(({ id, position }) => posMap.set(id, position));
        setPositions(posMap);
      } catch (err) {
        console.error('Failed to parse stored positions:', err);
      }
    }
  }, [config.localStorageKey]);

  // Save positions to localStorage when they change
  useEffect(() => {
    if (positions.size > 0) {
      const posArray: Array<{ id: string; position: Position }> = [];
      positions.forEach((position, id) => {
        posArray.push({ id, position });
      });
      localStorage.setItem(config.localStorageKey, JSON.stringify(posArray));
    }
  }, [positions, config.localStorageKey]);

  const handlePositionChange = (id: string, position: Position) => {
    setPositions(prev => new Map(prev).set(id, position));
    setFrontCardId(id);
  };

  const handleCardMouseDown = (e: React.MouseEvent) => {
    dragStartPos.current = { x: e.clientX, y: e.clientY };
    isDraggingRef.current = false;
  };

  const handleCardMouseMove = (e: React.MouseEvent) => {
    if (dragStartPos.current) {
      const dx = Math.abs(e.clientX - dragStartPos.current.x);
      const dy = Math.abs(e.clientY - dragStartPos.current.y);
      if (dx > 5 || dy > 5) {
        isDraggingRef.current = true;
      }
    }
  };

  const handleCardClick = (id: string) => (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!isDraggingRef.current) {
      setFrontCardId(id);
      onSelect(id);
      setShowDetailModal(true);
    }
    dragStartPos.current = null;
    isDraggingRef.current = false;
  };

  const handleCloseModal = () => setShowDetailModal(false);

  const selectedItem = useMemo(
    () => items.find(item => item.id === selectedId) || null,
    [items, selectedId]
  );

  return (
    <>
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        height: 'calc(100vh - 80px)',
        backgroundColor: '#fefdfb',
        border: '1px solid #e8e4df',
        borderRadius: '16px',
        overflow: 'hidden',
      }}>
        {/* Toolbar */}
        <div style={{
          padding: '4px 24px',
          borderBottom: '1px solid #e8e4df',
          backgroundColor: '#f9f7f4',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}>
          {toolbarConfig.showCount && (
            <div style={{ fontSize: '14px', color: '#6b5d52', fontWeight: 500 }}>
              {items.length} {items.length === 1 ? 'item' : 'items'}
            </div>
          )}
          <div style={{ display: 'flex', gap: '12px', marginLeft: 'auto' }}>
            {toolbarConfig.customActions}
            {onAddNew && toolbarConfig.addButtonLabel && (
              <button
                type="button"
                className="btn primary"
                onClick={onAddNew}
                style={{ padding: '10px 20px', fontSize: '14px', fontWeight: 600 }}
              >
                {toolbarConfig.addButtonLabel}
              </button>
            )}
          </div>
        </div>

        {/* Canvas */}
        <div ref={canvasRef} style={{ flex: 1, overflow: 'hidden' }}>
          <DraggableCanvas showGrid gridSize={20}>
            {items.map((item) => {
              const position = positions.get(item.id) || { x: 0, y: 0 };
              const components = componentMap[item.type];
              
              if (!components) {
                console.warn(`No component registered for item type: ${item.type}`);
                return null;
              }
              
              const { CardComponent } = components;
              
              return (
                <DraggableCard
                  key={`item-${item.id}`}
                  id={item.id}
                  position={position}
                  onPositionChange={handlePositionChange}
                  width={config.cardWidth}
                  zIndex={frontCardId === item.id ? 10 : 1}
                  style={{ borderRadius: config.cardBorderRadius, overflow: 'visible' }}
                >
                  <div
                    onMouseDown={handleCardMouseDown}
                    onMouseMove={handleCardMouseMove}
                    style={{
                      width: '100%',
                      height: '100%',
                      borderRadius: config.cardBorderRadius,
                      overflow: 'hidden',
                    }}
                  >
                    <CardComponent
                      item={item}
                      isSelected={selectedId === item.id}
                      onClick={() => {}}
                      onCardClick={handleCardClick(item.id)}
                    />
                  </div>
                </DraggableCard>
              );
            })}
          </DraggableCanvas>
        </div>

        {/* Empty State */}
        {items.length === 0 && (
          <div style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            textAlign: 'center',
            color: '#8a7c6f',
            pointerEvents: 'none',
          }}>
            <div style={{ fontSize: '64px', marginBottom: '16px' }}>{emptyStateConfig.icon}</div>
            <h2 style={{ marginBottom: '8px', color: '#6b5d52' }}>{emptyStateConfig.title}</h2>
            <p>{emptyStateConfig.description}</p>
          </div>
        )}
      </div>

      {/* Detail Modal */}
      {showDetailModal && selectedItem && (() => {
        const components = componentMap[selectedItem.type];
        if (!components) return null;
        const { DetailComponent } = components;
        
        return (
          <div
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: 'rgba(45, 37, 31, 0.5)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 1000,
              padding: '32px',
            }}
            onClick={handleCloseModal}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                backgroundColor: '#fefdfb',
                borderRadius: '16px',
                width: '90%',
                maxWidth: '1200px',
                height: '90vh',
                maxHeight: '800px',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                boxShadow: '0 20px 60px rgba(45, 37, 31, 0.3)',
              }}
            >
              <DetailComponent item={selectedItem} onClose={handleCloseModal} />
            </div>
          </div>
        );
      })()}
    </>
  );
}
