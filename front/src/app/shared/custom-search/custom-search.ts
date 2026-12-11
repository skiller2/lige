import { AngularGridInstance, Column, Formatter } from 'angular-slickgrid';
import { createDomElement } from '@slickgrid-universal/utils';

// Totales ya anotados para recalcularse al rearmar el pie, por grilla (se libera solo al destruir la grilla)
const footerRecalcKeys = new WeakMap<object, Set<string>>()

// Repite el cálculo del pie una sola vez cada vez que SlickGrid lo rearma al mostrar/ocultar columnas
function recalcOnColumnsUpdate(angularGrid: AngularGridInstance, key: string, recalc: () => void) {
    const slickGrid = angularGrid.slickGrid
    let registeredKeys = footerRecalcKeys.get(slickGrid)
    if (!registeredKeys) {
        registeredKeys = new Set<string>()
        footerRecalcKeys.set(slickGrid, registeredKeys)
    }
    if (registeredKeys.has(key)) return
    registeredKeys.add(key)
    slickGrid.onAfterUpdateColumns.subscribe(() => recalc())
}

export function columnTotal(column: string, angularGrid: AngularGridInstance) {
    recalcOnColumnsUpdate(angularGrid, 'total:' + column, () => columnTotal(column, angularGrid))

    const idx=angularGrid.slickGrid.getVisibleColumnIndex(column)
    const columnFooter = angularGrid.slickGrid.getFooterRowColumn(idx)
    const list = angularGrid.dataView.getItems()
    if (!columnFooter) return

    // Sin filas no hay total
    if (!list.length) {
        columnFooter.innerHTML = ''
        return
    }

    const columnId = angularGrid.slickGrid.getColumnIndex(column)
    const columnDetail: Column = angularGrid.slickGrid.getColumns()[columnId]
    let gridDataTotal = 0
    let totalDisplay: string

    if ((columnDetail.type == 'float' || columnDetail.type == 'number') || typeof list[0][column] === 'number') {
        for (let index = 0; index < list.length; index++) {
            gridDataTotal += list[index][column] || 0
        }

        totalDisplay = String((columnDetail.formatter) ? columnDetail.formatter(0, 0, gridDataTotal, columnDetail, null, angularGrid.slickGrid) : gridDataTotal)

        if (columnDetail.cssClass) columnFooter.classList.add(columnDetail.cssClass)
    } else {
        totalDisplay = list.length.toString()
    }
    columnFooter.innerHTML = totalDisplay
}


export function totalRecords(angularGrid: AngularGridInstance, colid:string='') {
    recalcOnColumnsUpdate(angularGrid, 'registros:' + colid, () => totalRecords(angularGrid, colid))

    const columnFooter = angularGrid.slickGrid.getFooterRowColumn(0)

    if (!columnFooter) return
    let cantData
    if (colid=='') {
        cantData = angularGrid.slickGrid.getData().getItemCount()
    } else {
    
        const items = angularGrid.slickGrid.getData().getItems().filter(row => row[colid] != '')
        cantData = items.length
    }
    columnFooter.style.position='relative' 
    columnFooter.innerHTML = (cantData)? `Registros:  ${cantData}`:''
    columnFooter.title = columnFooter.innerHTML

}



export const appIconFormatter: Formatter = (_row, _cell, _value, columnDef) => {
    const columnParams = columnDef?.params ?? {};
    const cssClasses = columnParams.iconCssClass || columnParams.icon || columnParams.formatterIcon;
    if (columnParams.icon || columnParams.formatterIcon) {
    }
  
    if (!cssClasses) {
      throw new Error('[Slickgrid-Universal] When using `Formatters.icon`, you must provide the "iconCssClass" via the generic "params". (e.g.: `{ formatter: Formatters.icon, params: { iconCssClass: "fa fa-search" }}`');
    }
    const elem:HTMLElement = createDomElement('a', { className:cssClasses })
//    elem.setAttribute('nz-icon','')
//    elem.setAttribute('nzType',cssClasses)
//    elem.setAttribute('nzTheme','outline')
    return elem
  };


