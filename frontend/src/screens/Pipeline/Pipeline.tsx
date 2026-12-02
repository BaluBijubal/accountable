/**
 * The board (PL1 to PL8). Cards are dragged with dnd-kit: a sortable list per column, the
 * keyboard sensor, and a lifted copy in a DragOverlay. `useCardDrag` follows the drag and saves
 * the drop.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DropAnimation,
  type KeyboardSensorOptions,
  type PointerSensorOptions,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { Plus } from 'lucide-react';
import { usePipeline } from '../../api/pipeline';
import type { BoardFigures, Pipeline as PipelineData, Stage } from '../../api/types';
import { Button } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { DealForm } from '../../forms/DealForm';
import { count, money } from '../../lib/format';
import { STAGES } from '../../lib/stages';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { readBoard } from './boardOrder';
import { Column } from './Column';
import { CardShell } from './DealCard';
import s from './Pipeline.module.css';
import { useCardDrag, type Lifted } from './useCardDrag';

export function Pipeline() {
  const pipeline = usePipeline();
  const [adding, setAdding] = useState<Stage | null>(null);
  const onAdd = useCallback((stage: Stage) => setAdding(stage), []);
  return (
    <div className={s.page}>
      <header className={s.head}>
        <h1 className={s.title}>Pipeline</h1>
        <HeadlineFigures figures={pipeline.data?.board} />
        <Button
          variant="primary"
          icon={<Plus size={16} aria-hidden="true" />}
          onClick={() => setAdding('new')}
          className={s.add}
        >
          Add deal
        </Button>
      </header>

      {pipeline.isError && !pipeline.data ? (
        <EmptyState
          title="Couldn't load the pipeline"
          body="Check that Accountable is still running, then refresh the page."
        />
      ) : (
        <Board data={pipeline.data} onAdd={onAdd} />
      )}

      <DealForm open={adding !== null} onOpenChange={(open) => !open && setAdding(null)} stage={adding ?? 'new'} />
    </div>
  );
}

/** The board's figures beside the title: a dash for each until the board has loaded. */
function HeadlineFigures({ figures }: { figures: BoardFigures | undefined }) {
  return (
    <dl className={s.boardFigures}>
      <div>
        <dt>Open deals</dt>
        <dd>{figures ? count(figures.count) : '–'}</dd>
      </div>
      <div>
        <dt>Open pipeline</dt>
        <dd>{figures ? money(figures.value) : '–'}</dd>
      </div>
      <div>
        <dt>Expected revenue</dt>
        <dd>{figures ? money(figures.expected) : '–'}</dd>
      </div>
    </dl>
  );
}

const SCREEN_READER_INSTRUCTIONS = {
  draggable:
    'To move a deal, press Space to pick it up. Use the arrow keys to move it within its column or to another column, then press Space to drop it, or Escape to cancel. Press Enter to open the deal.',
};

/** The six columns and the lifted card, in one drag-and-drop context. */
function Board({ data, onAdd }: { data: PipelineData | undefined; onAdd: (stage: Stage) => void }) {
  const navigate = useNavigate();
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const sensors = useBoardSensors();
  const { cards, saved } = useMemo(() => readBoard(data), [data]);
  const { drag, order, lifted, ghost, handlers, announcements } = useCardDrag(data, cards, saved);
  useGrabbingHand(drag !== null);
  const onOpen = useCallback((id: number) => navigate(`/deals/${id}`), [navigate]);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      {...handlers}
      accessibility={{ announcements, screenReaderInstructions: SCREEN_READER_INSTRUCTIONS }}
    >
      <div className={s.board}>
        {STAGES.map((stage) => (
          <Column
            key={stage}
            stage={stage}
            ids={order[stage]}
            cardsById={cards}
            figures={data?.columns.find((c) => c.stage === stage)}
            onAdd={onAdd}
            onOpen={onOpen}
            reducedMotion={reducedMotion}
            activeId={drag && order[stage].includes(drag.id) ? drag.id : null}
            ghost={drag?.from === stage ? ghost : null}
          />
        ))}
      </div>
      <LiftedCard lifted={lifted} reducedMotion={reducedMotion} />
    </DndContext>
  );
}

// A small movement starts a drag, so a click still opens the deal.
const POINTER: PointerSensorOptions = { activationConstraint: { distance: 6 } };
// Space picks a card up, the arrow keys move it, Space drops it (PL8). Enter opens the deal instead.
const KEYBOARD: KeyboardSensorOptions = {
  coordinateGetter: sortableKeyboardCoordinates,
  keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] },
};

function useBoardSensors() {
  return useSensors(useSensor(PointerSensor, POINTER), useSensor(KeyboardSensor, KEYBOARD));
}

/** The grabbing hand while a card is dragged, wherever the pointer is (the lifted copy doesn't take it). */
function useGrabbingHand(dragging: boolean) {
  useEffect(() => {
    if (!dragging) return;
    document.body.classList.add('dragging-card');
    return () => document.body.classList.remove('dragging-card');
  }, [dragging]);
}

const SETTLE: DropAnimation = { duration: 180, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' };

/**
 * The lifted copy that follows the pointer, tilted, then flies to the card's new place on the
 * drop. It lets the pointer through (see the CSS), so a second drag can start as it settles.
 */
function LiftedCard({ lifted, reducedMotion }: { lifted: Lifted | null; reducedMotion: boolean }) {
  return (
    <DragOverlay className={s.overlay} dropAnimation={reducedMotion ? null : SETTLE}>
      {lifted ? (
        // dnd-kit measures this plain box, not the tilted card inside it. A tilted box measures
        // wider, and the arrow keys would then take the card below for one to the right.
        <div>
          <CardShell card={lifted.card} stage={lifted.stage} state="lifted" />
        </div>
      ) : null}
    </DragOverlay>
  );
}
